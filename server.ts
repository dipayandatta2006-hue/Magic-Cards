import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { generateOfficial202Deck, validateDeck202 } from './src/shared/deck.ts';
import {
  callMagicAction,
  chooseBotMove,
  createInitialGameState,
  drawOrAcceptPenaltyAction,
  playCardAction,
} from './src/shared/rules.ts';
import type { ClientMessage, ServerMessage } from './src/shared/protocol.ts';
import type {
  GameMode,
  MicMode,
  PlayerAvatar,
  PlayerProfile,
  PublicGamePlayerView,
  PublicProfile,
  RoomInvite,
  RoomStateView,
  RoomSummary,
  SeatSlot,
  ServerGameState,
} from './src/shared/types.ts';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

interface PersistedStore {
  profiles: Record<string, PlayerProfile>;
}

interface RoomRecord {
  id: string;
  name: string;
  hostUid: string;
  mode: GameMode;
  maxPlayers: number;
  teamCount: number;
  micMode: MicMode;
  status: 'LOBBY' | 'PLAYING' | 'FINISHED';
  seats: SeatSlot[];
  game: ServerGameState | null;
  botTimer: ReturnType<typeof setTimeout> | null;
}

const DEFAULT_EMOJIS = ['🎩', '🦊', '🦁', '🦉', '🐉', '🦚', '🃏', '⚡'];

function ensureStore(): PersistedStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: PersistedStore = { profiles: {} };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as PersistedStore;
    if (!parsed || typeof parsed !== 'object' || !parsed.profiles) {
      return { profiles: {} };
    }
    return parsed;
  } catch {
    return { profiles: {} };
  }
}

const store: PersistedStore = ensureStore();

function saveStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

function generateUnique8DigitUid(): string {
  for (let attempt = 0; attempt < 5000; attempt++) {
    const uid = String(Math.floor(10000000 + Math.random() * 90000000));
    if (!store.profiles[uid]) {
      return uid;
    }
  }
  return String(Date.now()).slice(-8);
}

function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Player';
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 20);
  return cleaned.length >= 2 ? cleaned : 'Player';
}

function sanitizeAvatar(raw: unknown): PlayerAvatar {
  if (!raw || typeof raw !== 'object') {
    return { kind: 'EMOJI', value: '🃏' };
  }
  const candidate = raw as { kind?: unknown; value?: unknown };
  if (candidate.kind === 'EMOJI' && typeof candidate.value === 'string') {
    return { kind: 'EMOJI', value: candidate.value.slice(0, 8) || '🃏' };
  }
  if (candidate.kind === 'INITIALS' && typeof candidate.value === 'string') {
    const allowedColors = ['GOLD', 'BROWN', 'PINK', 'ORANGE', 'BLACK', 'EMERALD'];
    const token = allowedColors.includes(candidate.value) ? candidate.value : 'GOLD';
    return { kind: 'INITIALS', value: token };
  }
  if (candidate.kind === 'IMAGE' && typeof candidate.value === 'string') {
    // Allow strictly safe data URLs for PNG/JPEG/WEBP up to 350KB
    if (
      /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(candidate.value) &&
      candidate.value.length <= 360000
    ) {
      return { kind: 'IMAGE', value: candidate.value };
    }
  }
  return { kind: 'EMOJI', value: '🃏' };
}

// Active WebSocket sessions
const socketToUid = new Map<WebSocket, string>();
const uidToSockets = new Map<string, Set<WebSocket>>();
const uidToRoomId = new Map<string, string>();
const rooms = new Map<string, RoomRecord>();

function isUidOnline(uid: string): boolean {
  const set = uidToSockets.get(uid);
  if (!set || set.size === 0) return false;
  for (const ws of set) {
    if (ws.readyState === WebSocket.OPEN) return true;
  }
  return false;
}

function sendToSocket(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function sendToUid(uid: string, msg: ServerMessage): void {
  const sockets = uidToSockets.get(uid);
  if (!sockets) return;
  const payload = JSON.stringify(msg);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function getFriendProfiles(profile: PlayerProfile): PublicProfile[] {
  return profile.friends
    .map((fUid) => store.profiles[fUid])
    .filter((p): p is PlayerProfile => Boolean(p))
    .map((p) => ({
      uid: p.uid,
      displayName: p.displayName,
      avatar: p.avatar,
      online: isUidOnline(p.uid),
    }));
}

function syncProfileToUser(uid: string): void {
  const profile = store.profiles[uid];
  if (!profile) return;
  sendToUid(uid, {
    type: 'profile:sync',
    profile,
    friendProfiles: getFriendProfiles(profile),
  });
}

function syncFriendsPresence(uid: string): void {
  const profile = store.profiles[uid];
  if (!profile) return;
  for (const friendUid of profile.friends) {
    if (isUidOnline(friendUid)) {
      syncProfileToUser(friendUid);
    }
  }
}

function getRoomSummaries(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const room of rooms.values()) {
    const host = store.profiles[room.hostUid];
    list.push({
      id: room.id,
      name: room.name,
      hostUid: room.hostUid,
      hostName: host?.displayName ?? 'Host',
      mode: room.mode,
      maxPlayers: room.maxPlayers,
      teamCount: room.teamCount,
      occupiedCount: room.seats.filter((s) => s.occupantUid !== null).length,
      status: room.status,
    });
  }
  return list.sort((a, b) => (a.status === 'LOBBY' ? -1 : 1) - (b.status === 'LOBBY' ? -1 : 1));
}

function broadcastRoomList(): void {
  const summaries = getRoomSummaries();
  for (const uid of uidToSockets.keys()) {
    sendToUid(uid, { type: 'room:list_update', rooms: summaries });
  }
}

function buildClientRoomView(room: RoomRecord, viewerUid: string): RoomStateView {
  let clientGame: RoomStateView['game'] = null;

  if (room.game) {
    const g = room.game;
    const viewerPlayer = g.players.find((p) => p.uid === viewerUid) ?? null;
    const viewerTeamId = viewerPlayer?.teamId ?? null;

    const playersView: PublicGamePlayerView[] = g.players.map((gp) => {
      const seat = room.seats.find((s) => s.seatIndex === gp.seatIndex);
      const isSelf = gp.uid === viewerUid;
      const isTeammate =
        g.mode === 'TEAM' &&
        viewerTeamId !== null &&
        gp.teamId !== null &&
        gp.teamId === viewerTeamId;

      return {
        uid: gp.uid,
        seatIndex: gp.seatIndex,
        teamId: gp.teamId,
        displayName: gp.displayName,
        avatar: gp.avatar,
        isBot: gp.isBot,
        connected: gp.isBot ? true : isUidOnline(gp.uid),
        cardCount: gp.hand.length,
        // Solo mode: only self sees hand. Team mode: teammates can view each other's hands!
        visibleHand: isSelf || isTeammate ? gp.hand : null,
        magicPending: gp.magicPending,
        calledMagic: gp.calledMagic,
        micEnabled: seat?.micEnabled ?? false,
        speaking: seat?.speaking ?? false,
      };
    });

    clientGame = {
      roomId: g.roomId,
      mode: g.mode,
      teamCount: g.teamCount,
      drawPileCount: g.drawPile.length,
      discardCount: g.discardPile.length,
      topCard: g.topCard,
      activeColor: g.activeColor,
      direction: g.direction,
      currentTurnSeat: g.currentTurnSeat,
      drawStack: g.drawStack,
      stackTier: g.stackTier,
      players: playersView,
      winnerUid: g.winnerUid,
      winnerTeamId: g.winnerTeamId,
      turnNumber: g.turnNumber,
      logs: g.logs,
    };
  }

  return {
    id: room.id,
    name: room.name,
    hostUid: room.hostUid,
    mode: room.mode,
    maxPlayers: room.maxPlayers,
    teamCount: room.teamCount,
    micMode: room.micMode,
    status: room.status,
    seats: room.seats.map((s) => ({
      ...s,
      connected: s.isBot ? true : s.occupantUid ? isUidOnline(s.occupantUid) : false,
    })),
    game: clientGame,
  };
}

function broadcastRoomState(room: RoomRecord): void {
  for (const seat of room.seats) {
    if (seat.occupantUid && !seat.isBot) {
      sendToUid(seat.occupantUid, {
        type: 'room:state',
        room: buildClientRoomView(room, seat.occupantUid),
      });
    }
  }
}

function clearBotTimer(room: RoomRecord): void {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
}

function scheduleBotTurnIfNeeded(room: RoomRecord): void {
  clearBotTimer(room);
  const g = room.game;
  if (!g || g.winnerUid) return;

  const current = g.players[g.currentTurnSeat];
  if (!current || !current.isBot) return;

  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    if (!room.game || room.game.winnerUid) return;
    const active = room.game.players[room.game.currentTurnSeat];
    if (!active || !active.isBot) return;

    const move = chooseBotMove(room.game, active);
    if (move.action === 'PLAY') {
      playCardAction(room.game, active.uid, move.cardId, move.chosenColor);
      // If bot hit 2 cards, let bot call MAGIC 85% of the time after a tiny beat
      if (!room.game.winnerUid && active.hand.length <= 2 && active.magicPending && Math.random() < 0.85) {
        callMagicAction(room.game, active.uid);
      }
    } else {
      drawOrAcceptPenaltyAction(room.game, active.uid);
    }

    if (room.game.winnerUid) {
      room.status = 'FINISHED';
      broadcastRoomList();
    }

    broadcastRoomState(room);
    scheduleBotTurnIfNeeded(room);
  }, 850);
}

function createRoomSeats(mode: GameMode, maxPlayers: number, teamCount: number): SeatSlot[] {
  const seats: SeatSlot[] = [];
  for (let i = 0; i < maxPlayers; i++) {
    seats.push({
      seatIndex: i,
      teamId: mode === 'TEAM' ? i % teamCount : null,
      occupantUid: null,
      displayName: null,
      avatar: null,
      isBot: false,
      ready: false,
      connected: false,
      micEnabled: false,
      speaking: false,
    });
  }
  return seats;
}

function removeUserFromCurrentRoom(uid: string): void {
  const roomId = uidToRoomId.get(uid);
  if (!roomId) return;
  uidToRoomId.delete(uid);

  const room = rooms.get(roomId);
  if (!room) return;

  const seat = room.seats.find((s) => s.occupantUid === uid);
  if (seat) {
    seat.occupantUid = null;
    seat.displayName = null;
    seat.avatar = null;
    seat.isBot = false;
    seat.ready = false;
    seat.connected = false;
    seat.micEnabled = false;
    seat.speaking = false;
  }

  // If game is in progress, replace departed human seat with CPU bot or end if no humans left
  const remainingHumans = room.seats.filter((s) => s.occupantUid !== null && !s.isBot);
  if (remainingHumans.length === 0) {
    clearBotTimer(room);
    rooms.delete(room.id);
    broadcastRoomList();
    return;
  }

  if (room.hostUid === uid) {
    room.hostUid = remainingHumans[0].occupantUid!;
  }

  if (room.game && seat) {
    const gp = room.game.players.find((p) => p.uid === uid);
    if (gp) {
      gp.isBot = true;
      gp.displayName = `${gp.displayName} (CPU)`;
      seat.occupantUid = gp.uid;
      seat.displayName = gp.displayName;
      seat.avatar = gp.avatar;
      seat.isBot = true;
      seat.connected = true;
      scheduleBotTurnIfNeeded(room);
    }
  }

  broadcastRoomState(room);
  broadcastRoomList();
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  // REST API endpoints
  app.get('/api/health', (_req, res) => {
    const report = validateDeck202(generateOfficial202Deck());
    res.json({
      ok: true,
      deckValid: report.valid,
      totalCards: report.totalCards,
    });
  });

  app.get('/api/deck/validate', (_req, res) => {
    const report = validateDeck202(generateOfficial202Deck());
    res.json(report);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.on('message', (rawData) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(rawData)) as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'auth:hello') {
        let uid = typeof msg.uid === 'string' && /^\d{8}$/.test(msg.uid) ? msg.uid : '';
        if (!uid || !store.profiles[uid]) {
          uid = uid && /^\d{8}$/.test(uid) ? uid : generateUnique8DigitUid();
          const emoji = DEFAULT_EMOJIS[Math.floor(Math.random() * DEFAULT_EMOJIS.length)];
          store.profiles[uid] = {
            uid,
            displayName: sanitizeDisplayName(msg.displayName ?? `Player ${uid.slice(-4)}`),
            avatar: { kind: 'EMOJI', value: emoji },
            friends: [],
            incomingRequests: [],
            outgoingRequests: [],
          };
          saveStore();
        }

        socketToUid.set(ws, uid);
        let set = uidToSockets.get(uid);
        if (!set) {
          set = new Set();
          uidToSockets.set(uid, set);
        }
        set.add(ws);

        const profile = store.profiles[uid];
        const currentRoomId = uidToRoomId.get(uid);
        const currentRoom = currentRoomId ? rooms.get(currentRoomId) ?? null : null;

        sendToSocket(ws, {
          type: 'auth:welcome',
          profile,
          friendProfiles: getFriendProfiles(profile),
          rooms: getRoomSummaries(),
          activeRoom: currentRoom ? buildClientRoomView(currentRoom, uid) : null,
        });

        syncFriendsPresence(uid);
        if (currentRoom) {
          broadcastRoomState(currentRoom);
        }
        return;
      }

      const uid = socketToUid.get(ws);
      if (!uid || !store.profiles[uid]) {
        sendToSocket(ws, { type: 'toast', level: 'error', message: 'Session not initialized.' });
        return;
      }

      const profile = store.profiles[uid];

      switch (msg.type) {
        case 'profile:update': {
          profile.displayName = sanitizeDisplayName(msg.displayName);
          profile.avatar = sanitizeAvatar(msg.avatar);
          saveStore();

          // Update in current room if seated
          const roomId = uidToRoomId.get(uid);
          if (roomId) {
            const room = rooms.get(roomId);
            if (room) {
              const seat = room.seats.find((s) => s.occupantUid === uid);
              if (seat) {
                seat.displayName = profile.displayName;
                seat.avatar = profile.avatar;
              }
              if (room.game) {
                const gp = room.game.players.find((p) => p.uid === uid);
                if (gp) {
                  gp.displayName = profile.displayName;
                  gp.avatar = profile.avatar;
                }
              }
              broadcastRoomState(room);
            }
          }

          syncProfileToUser(uid);
          syncFriendsPresence(uid);
          sendToSocket(ws, { type: 'toast', level: 'success', message: 'Profile updated.' });
          break;
        }

        case 'friend:request': {
          const targetUid = typeof msg.targetUid === 'string' ? msg.targetUid.trim() : '';
          if (!/^\d{8}$/.test(targetUid)) {
            sendToSocket(ws, { type: 'toast', level: 'error', message: 'Enter a valid 8-digit UID.' });
            return;
          }
          if (targetUid === uid) {
            sendToSocket(ws, { type: 'toast', level: 'error', message: 'You cannot add yourself.' });
            return;
          }
          const target = store.profiles[targetUid];
          if (!target) {
            sendToSocket(ws, {
              type: 'toast',
              level: 'error',
              message: `No player found with UID ${targetUid}.`,
            });
            return;
          }
          if (profile.friends.includes(targetUid)) {
            sendToSocket(ws, {
              type: 'toast',
              level: 'info',
              message: `${target.displayName} is already your friend.`,
            });
            return;
          }
          if (target.incomingRequests.some((r) => r.fromUid === uid)) {
            sendToSocket(ws, {
              type: 'toast',
              level: 'info',
              message: 'Friend request already sent.',
            });
            return;
          }

          target.incomingRequests.push({
            fromUid: uid,
            fromName: profile.displayName,
            fromAvatar: profile.avatar,
            createdAt: Date.now(),
          });
          if (!profile.outgoingRequests.includes(targetUid)) {
            profile.outgoingRequests.push(targetUid);
          }
          saveStore();

          syncProfileToUser(uid);
          syncProfileToUser(targetUid);
          sendToUid(targetUid, {
            type: 'toast',
            level: 'info',
            message: `${profile.displayName} (${uid}) sent you a friend request!`,
          });
          sendToSocket(ws, {
            type: 'toast',
            level: 'success',
            message: `Friend request sent to ${target.displayName}.`,
          });
          break;
        }

        case 'friend:respond': {
          const fromUid = msg.fromUid;
          profile.incomingRequests = profile.incomingRequests.filter((r) => r.fromUid !== fromUid);
          const sender = store.profiles[fromUid];
          if (sender) {
            sender.outgoingRequests = sender.outgoingRequests.filter((id) => id !== uid);
            if (msg.accept) {
              if (!profile.friends.includes(fromUid)) profile.friends.push(fromUid);
              if (!sender.friends.includes(uid)) sender.friends.push(uid);
            }
          }
          saveStore();
          syncProfileToUser(uid);
          if (sender) {
            syncProfileToUser(fromUid);
            sendToUid(fromUid, {
              type: 'toast',
              level: msg.accept ? 'success' : 'info',
              message: msg.accept
                ? `${profile.displayName} accepted your friend request!`
                : `${profile.displayName} declined your friend request.`,
            });
          }
          break;
        }

        case 'friend:remove': {
          const targetUid = msg.targetUid;
          profile.friends = profile.friends.filter((id) => id !== targetUid);
          const target = store.profiles[targetUid];
          if (target) {
            target.friends = target.friends.filter((id) => id !== uid);
          }
          saveStore();
          syncProfileToUser(uid);
          syncProfileToUser(targetUid);
          break;
        }

        case 'room:list': {
          sendToSocket(ws, { type: 'room:list_update', rooms: getRoomSummaries() });
          break;
        }

        case 'room:create': {
          removeUserFromCurrentRoom(uid);

          const mode: GameMode = msg.mode === 'TEAM' ? 'TEAM' : 'SOLO';
          const minP = mode === 'TEAM' ? 4 : 2;
          const maxPlayers = Math.max(minP, Math.min(10, Math.floor(msg.maxPlayers || minP)));
          const teamCount =
            mode === 'TEAM'
              ? Math.max(2, Math.min(5, Math.min(Math.floor(msg.teamCount || 2), Math.floor(maxPlayers / 2))))
              : 0;

          const roomId = generateRoomCode();
          const seats = createRoomSeats(mode, maxPlayers, teamCount);
          seats[0].occupantUid = uid;
          seats[0].displayName = profile.displayName;
          seats[0].avatar = profile.avatar;
          seats[0].connected = true;
          seats[0].ready = true;

          const room: RoomRecord = {
            id: roomId,
            name: sanitizeDisplayName(msg.name || `${profile.displayName}'s Table`),
            hostUid: uid,
            mode,
            maxPlayers,
            teamCount,
            micMode: mode === 'TEAM' ? 'PRIVATE_TEAM' : 'OPEN_ALL',
            status: 'LOBBY',
            seats,
            game: null,
            botTimer: null,
          };

          rooms.set(roomId, room);
          uidToRoomId.set(uid, roomId);
          broadcastRoomState(room);
          broadcastRoomList();
          break;
        }

        case 'room:join': {
          const targetRoom = rooms.get(msg.roomId.trim().toUpperCase());
          if (!targetRoom) {
            sendToSocket(ws, { type: 'toast', level: 'error', message: 'Table room not found.' });
            return;
          }
          if (targetRoom.status !== 'LOBBY') {
            // Allow rejoin if already seated in this game
            const existingSeat = targetRoom.seats.find((s) => s.occupantUid === uid);
            if (!existingSeat) {
              sendToSocket(ws, {
                type: 'toast',
                level: 'error',
                message: 'Match already in progress at that table.',
              });
              return;
            }
          }

          if (uidToRoomId.get(uid) !== targetRoom.id) {
            removeUserFromCurrentRoom(uid);
          }

          let seat = targetRoom.seats.find((s) => s.occupantUid === uid);
          if (!seat) {
            if (
              typeof msg.preferredSeatIndex === 'number' &&
              targetRoom.seats[msg.preferredSeatIndex] &&
              targetRoom.seats[msg.preferredSeatIndex].occupantUid === null
            ) {
              seat = targetRoom.seats[msg.preferredSeatIndex];
            } else {
              seat = targetRoom.seats.find((s) => s.occupantUid === null);
            }
          }

          if (!seat) {
            sendToSocket(ws, { type: 'toast', level: 'error', message: 'Table is full.' });
            return;
          }

          seat.occupantUid = uid;
          seat.displayName = profile.displayName;
          seat.avatar = profile.avatar;
          seat.isBot = false;
          seat.ready = true;
          seat.connected = true;

          uidToRoomId.set(uid, targetRoom.id);
          broadcastRoomState(targetRoom);
          broadcastRoomList();
          break;
        }

        case 'room:leave': {
          removeUserFromCurrentRoom(uid);
          sendToUid(uid, { type: 'room:state', room: null });
          break;
        }

        case 'room:switch_seat': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room || room.status !== 'LOBBY') return;

          const currentSeat = room.seats.find((s) => s.occupantUid === uid);
          const targetSeat = room.seats[msg.seatIndex];
          if (!currentSeat || !targetSeat || targetSeat.occupantUid !== null) {
            sendToSocket(ws, { type: 'toast', level: 'error', message: 'Seat is already occupied.' });
            return;
          }

          targetSeat.occupantUid = currentSeat.occupantUid;
          targetSeat.displayName = currentSeat.displayName;
          targetSeat.avatar = currentSeat.avatar;
          targetSeat.isBot = false;
          targetSeat.ready = true;
          targetSeat.connected = true;
          targetSeat.micEnabled = currentSeat.micEnabled;

          currentSeat.occupantUid = null;
          currentSeat.displayName = null;
          currentSeat.avatar = null;
          currentSeat.ready = false;
          currentSeat.connected = false;
          currentSeat.micEnabled = false;
          currentSeat.speaking = false;

          broadcastRoomState(room);
          break;
        }

        case 'room:set_seat_team': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room || room.status !== 'LOBBY' || room.mode !== 'TEAM') return;

          const targetSeat = room.seats[msg.seatIndex];
          if (!targetSeat) return;
          if (room.hostUid !== uid && targetSeat.occupantUid !== uid) return;

          if (msg.teamId >= 0 && msg.teamId < room.teamCount) {
            targetSeat.teamId = msg.teamId;
            broadcastRoomState(room);
          }
          break;
        }

        case 'room:add_bot': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room || room.status !== 'LOBBY' || room.hostUid !== uid) return;

          const seat = room.seats[msg.seatIndex];
          if (!seat || seat.occupantUid !== null) return;

          const botUid = `BOT-${room.id}-${seat.seatIndex + 1}`;
          const botEmoji = DEFAULT_EMOJIS[(seat.seatIndex + 2) % DEFAULT_EMOJIS.length];
          seat.occupantUid = botUid;
          seat.displayName = `CPU ${seat.seatIndex + 1}`;
          seat.avatar = { kind: 'EMOJI', value: botEmoji };
          seat.isBot = true;
          seat.ready = true;
          seat.connected = true;
          seat.micEnabled = false;

          broadcastRoomState(room);
          broadcastRoomList();
          break;
        }

        case 'room:remove_bot': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room || room.status !== 'LOBBY' || room.hostUid !== uid) return;

          const seat = room.seats[msg.seatIndex];
          if (!seat || !seat.isBot) return;

          seat.occupantUid = null;
          seat.displayName = null;
          seat.avatar = null;
          seat.isBot = false;
          seat.ready = false;
          seat.connected = false;

          broadcastRoomState(room);
          broadcastRoomList();
          break;
        }

        case 'room:invite_friend': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room || room.status !== 'LOBBY') return;

          const targetUid = msg.targetUid;
          if (!profile.friends.includes(targetUid)) {
            sendToSocket(ws, { type: 'toast', level: 'error', message: 'You can only invite friends.' });
            return;
          }
          if (!isUidOnline(targetUid)) {
            sendToSocket(ws, { type: 'toast', level: 'error', message: 'Friend is currently offline.' });
            return;
          }
          const seat = room.seats[msg.seatIndex];
          if (!seat || seat.occupantUid !== null) {
            sendToSocket(ws, { type: 'toast', level: 'error', message: 'Selected seat is not open.' });
            return;
          }

          const invite: RoomInvite = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            roomId: room.id,
            roomName: room.name,
            mode: room.mode,
            seatIndex: msg.seatIndex,
            fromUid: uid,
            fromName: profile.displayName,
            createdAt: Date.now(),
          };
          sendToUid(targetUid, { type: 'room:invite_received', invite });
          sendToSocket(ws, {
            type: 'toast',
            level: 'success',
            message: `Seat ${msg.seatIndex + 1} invite sent!`,
          });
          break;
        }

        case 'room:set_mic_mode': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room || room.hostUid !== uid) return;
          room.micMode = msg.micMode === 'PRIVATE_TEAM' && room.mode === 'TEAM' ? 'PRIVATE_TEAM' : 'OPEN_ALL';
          broadcastRoomState(room);
          break;
        }

        case 'room:start_game':
        case 'room:restart_game': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room || room.hostUid !== uid) return;

          const seated = room.seats.filter((s) => s.occupantUid !== null);
          const minRequired = room.mode === 'TEAM' ? 4 : 2;
          if (seated.length < minRequired) {
            sendToSocket(ws, {
              type: 'toast',
              level: 'error',
              message: `${room.mode === 'TEAM' ? 'Team Mode' : 'Solo Mode'} requires at least ${minRequired} seated players.`,
            });
            return;
          }

          if (room.mode === 'TEAM') {
            const teamsWithPlayers = new Set(seated.map((s) => s.teamId));
            if (teamsWithPlayers.size < 2) {
              sendToSocket(ws, {
                type: 'toast',
                level: 'error',
                message: 'Team Mode requires players on at least 2 different teams.',
              });
              return;
            }
          }

          try {
            clearBotTimer(room);
            room.game = createInitialGameState(
              room.id,
              room.mode,
              room.teamCount,
              seated.map((s) => ({
                uid: s.occupantUid!,
                seatIndex: s.seatIndex,
                teamId: s.teamId,
                displayName: s.displayName ?? 'Player',
                avatar: s.avatar ?? { kind: 'EMOJI', value: '🃏' },
                isBot: s.isBot,
                connected: s.connected,
              })),
            );
            room.status = 'PLAYING';
            broadcastRoomState(room);
            broadcastRoomList();
            scheduleBotTurnIfNeeded(room);
          } catch (err) {
            sendToSocket(ws, {
              type: 'toast',
              level: 'error',
              message: err instanceof Error ? err.message : 'Unable to start match.',
            });
          }
          break;
        }

        case 'room:back_to_lobby': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room || room.hostUid !== uid) return;
          clearBotTimer(room);
          room.game = null;
          room.status = 'LOBBY';
          broadcastRoomState(room);
          broadcastRoomList();
          break;
        }

        case 'game:play_card': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room || !room.game) return;

          const result = playCardAction(room.game, uid, msg.cardId, msg.chosenColor);
          if (!result.ok) {
            sendToSocket(ws, { type: 'toast', level: 'error', message: result.error ?? 'Illegal move.' });
            return;
          }

          if (room.game.winnerUid) {
            room.status = 'FINISHED';
            clearBotTimer(room);
            broadcastRoomList();
          }

          broadcastRoomState(room);
          scheduleBotTurnIfNeeded(room);
          break;
        }

        case 'game:draw': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room || !room.game) return;

          const result = drawOrAcceptPenaltyAction(room.game, uid);
          if (!result.ok) {
            sendToSocket(ws, { type: 'toast', level: 'error', message: result.error ?? 'Cannot draw.' });
            return;
          }

          broadcastRoomState(room);
          scheduleBotTurnIfNeeded(room);
          break;
        }

        case 'game:call_magic': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room || !room.game) return;

          const result = callMagicAction(room.game, uid);
          if (!result.ok) {
            sendToSocket(ws, { type: 'toast', level: 'error', message: result.error ?? 'Cannot call MAGIC.' });
            return;
          }

          broadcastRoomState(room);
          break;
        }

        case 'voice:mic_state': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room) return;
          const seat = room.seats.find((s) => s.occupantUid === uid);
          if (seat) {
            seat.micEnabled = Boolean(msg.enabled);
            if (!seat.micEnabled) seat.speaking = false;
            broadcastRoomState(room);
          }
          break;
        }

        case 'voice:speaking': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room) return;
          const seat = room.seats.find((s) => s.occupantUid === uid);
          if (seat && seat.speaking !== Boolean(msg.speaking)) {
            seat.speaking = Boolean(msg.speaking);
            broadcastRoomState(room);
          }
          break;
        }

        case 'webrtc:signal': {
          const roomId = uidToRoomId.get(uid);
          const room = roomId ? rooms.get(roomId) : undefined;
          if (!room) return;

          const senderSeat = room.seats.find((s) => s.occupantUid === uid);
          const targetSeat = room.seats.find((s) => s.occupantUid === msg.toUid);
          if (!senderSeat || !targetSeat || targetSeat.isBot) return;

          // Enforce Private Team Mic isolation on server
          if (room.mode === 'TEAM' && room.micMode === 'PRIVATE_TEAM') {
            if (senderSeat.teamId === null || senderSeat.teamId !== targetSeat.teamId) {
              return;
            }
          }

          sendToUid(msg.toUid, {
            type: 'webrtc:signal',
            fromUid: uid,
            signalType: msg.signalType,
            payload: msg.payload,
          });
          break;
        }
      }
    });

    ws.on('close', () => {
      const uid = socketToUid.get(ws);
      socketToUid.delete(ws);
      if (!uid) return;

      const set = uidToSockets.get(uid);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          uidToSockets.delete(uid);
        }
      }

      syncFriendsPresence(uid);

      const roomId = uidToRoomId.get(uid);
      if (roomId) {
        const room = rooms.get(roomId);
        if (room) {
          const seat = room.seats.find((s) => s.occupantUid === uid);
          if (seat && !isUidOnline(uid)) {
            seat.connected = false;
            seat.speaking = false;
            broadcastRoomState(room);
          }
        }
      }
    });
  });

  // Vite middleware in dev, static serving in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Dipayan Magic Cards server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup error:', err);
  process.exit(1);
});

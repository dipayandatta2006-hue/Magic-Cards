import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Plus, Users } from 'lucide-react';
import { AvatarBadge } from './components/AvatarBadge.tsx';
import { DeckRulesModal } from './components/DeckRulesModal.tsx';
import { GameTableView } from './components/GameTableView.tsx';
import { PlayingCard } from './components/PlayingCard.tsx';
import { ProfileFriendsModal } from './components/ProfileFriendsModal.tsx';
import { TableLobbyView } from './components/TableLobbyView.tsx';
import { useVoiceChat } from './hooks/useVoiceChat.ts';
import type { ClientMessage, ServerMessage } from './shared/protocol.ts';
import type {
  Card,
  CardColor,
  GameMode,
  MicMode,
  PlayerAvatar,
  PlayerProfile,
  PublicProfile,
  RoomInvite,
  RoomStateView,
  RoomSummary,
} from './shared/types.ts';
import { soundEngine } from './utils/sound.ts';

const UID_STORAGE_KEY = 'dmc_player_uid_v1';

const SHOWCASE_CARDS: Card[] = [
  { id: 'hero-1', type: 'NUMBER', suiteColor: 'BROWN', color: 'BROWN', number: 15 },
  { id: 'hero-2', type: 'REVERSE', suiteColor: 'PINK', color: 'PINK', number: null },
  { id: 'hero-3', type: 'GOLD_DRAW_8', suiteColor: 'GOLD', color: null, number: null },
  { id: 'hero-4', type: 'WILD', suiteColor: 'WILD', color: null, number: null },
  { id: 'hero-5', type: 'GOLD_SHUFFLE', suiteColor: 'GOLD', color: null, number: null },
];

interface ToastItem {
  id: string;
  level: 'info' | 'success' | 'error';
  message: string;
}

export default function App() {
  const [connected, setConnected] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [friendProfiles, setFriendProfiles] = useState<PublicProfile[]>([]);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomStateView | null>(null);
  const [invites, setInvites] = useState<RoomInvite[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);

  // Create room form state
  const [roomName, setRoomName] = useState('');
  const [mode, setMode] = useState<GameMode>('SOLO');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [teamCount, setTeamCount] = useState(2);
  const [joinCode, setJoinCode] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const handleSignalRef = useRef<
    ((fromUid: string, signalType: 'offer' | 'answer' | 'ice', payload: unknown) => Promise<void>) | null
  >(null);

  const pushToast = useCallback((level: ToastItem['level'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, level, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const sendMessage = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const voice = useVoiceChat({
    myUid: profile?.uid ?? null,
    room: activeRoom,
    sendMessage: sendMessage as unknown as Parameters<typeof useVoiceChat>[0]['sendMessage'],
  });

  useEffect(() => {
    handleSignalRef.current = voice.handleIncomingSignal;
  }, [voice.handleIncomingSignal]);

  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        setConnected(true);
        const savedUid = window.localStorage.getItem(UID_STORAGE_KEY) ?? undefined;
        ws.send(JSON.stringify({ type: 'auth:hello', uid: savedUid }));
      };

      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(ev.data)) as ServerMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'auth:welcome':
            window.localStorage.setItem(UID_STORAGE_KEY, msg.profile.uid);
            setProfile(msg.profile);
            setFriendProfiles(msg.friendProfiles);
            setRooms(msg.rooms);
            setActiveRoom(msg.activeRoom);
            break;
          case 'profile:sync':
            setProfile(msg.profile);
            setFriendProfiles(msg.friendProfiles);
            break;
          case 'room:list_update':
            setRooms(msg.rooms);
            break;
          case 'room:state':
            setActiveRoom(msg.room);
            break;
          case 'room:invite_received':
            setInvites((prev) => [msg.invite, ...prev.filter((i) => i.id !== msg.invite.id)]);
            soundEngine.playPower();
            break;
          case 'toast':
            pushToast(msg.level, msg.message);
            if (msg.level === 'error') {
              soundEngine.playPenalty();
            }
            break;
          case 'webrtc:signal':
            void handleSignalRef.current?.(msg.fromUid, msg.signalType, msg.payload);
            break;
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnected(false);
        reconnectTimerRef.current = window.setTimeout(connect, 1800);
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [pushToast]);

  const handleModeChange = (nextMode: GameMode) => {
    setMode(nextMode);
    if (nextMode === 'TEAM') {
      if (maxPlayers < 4) setMaxPlayers(4);
      if (teamCount < 2) setTeamCount(2);
    }
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage({
      type: 'room:create',
      name: roomName.trim() || `${profile?.displayName ?? 'Player'}'s Table`,
      mode,
      maxPlayers,
      teamCount: mode === 'TEAM' ? teamCount : 0,
    });
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    sendMessage({ type: 'room:join', roomId: joinCode.trim().toUpperCase() });
    setJoinCode('');
  };

  const handleToggleSfx = () => {
    const next = !sfxMuted;
    setSfxMuted(next);
    soundEngine.muted = next;
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#081310] text-[#F4EFE6] flex flex-col">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      {(!activeRoom || activeRoom.status === 'LOBBY') && (
        <header className="border-b border-white/10 bg-[#081310]/95 backdrop-blur-md sticky top-0 z-40">
          <div className="mx-auto max-w-7xl flex items-center justify-between gap-8 px-4 sm:px-6 py-3.5">
            {/* Zone 1: Single-element Brand Wordmark */}
            <button
              type="button"
              onClick={() => {
                if (activeRoom) sendMessage({ type: 'room:leave' });
              }}
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#F7E08B] whitespace-nowrap shrink-0 text-left"
            >
              Dipayan Magic Cards
            </button>

            {/* Zone 2: Clean single-line text links */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#B8C4BE]">
              <button
                type="button"
                onClick={() => scrollToSection('open-tables')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Open Tables
              </button>
              <button
                type="button"
                onClick={() => setRulesModalOpen(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                202-Card Deck
              </button>
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Friends{profile && profile.incomingRequests.length > 0 ? ` (${profile.incomingRequests.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                UID {profile?.uid ?? '--------'}
              </button>
            </nav>

            {/* Zone 3: Single Primary Action */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/35 bg-[#11221C] px-3.5 py-2 text-xs font-semibold text-[#F7E08B] hover:bg-[#173028] transition-colors whitespace-nowrap shrink-0"
              >
                {profile && (
                  <AvatarBadge avatar={profile.avatar} displayName={profile.displayName} size="sm" />
                )}
                <span>{profile?.displayName ?? 'Profile'}</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Content Area */}
      {activeRoom && activeRoom.status !== 'LOBBY' && activeRoom.game && profile ? (
        <GameTableView
          room={activeRoom}
          myUid={profile.uid}
          micEnabled={voice.micEnabled}
          speakerMuted={voice.speakerMuted}
          sfxMuted={sfxMuted}
          onToggleMic={() => void voice.toggleMic()}
          onToggleSpeaker={() => voice.setSpeakerMuted((v) => !v)}
          onToggleSfx={handleToggleSfx}
          onSetMicMode={(micMode: MicMode) => sendMessage({ type: 'room:set_mic_mode', micMode })}
          onPlayCard={(cardId: string, chosenColor?: CardColor) =>
            sendMessage({ type: 'game:play_card', cardId, chosenColor })
          }
          onDraw={() => {
            soundEngine.playDraw();
            sendMessage({ type: 'game:draw' });
          }}
          onCallMagic={() => sendMessage({ type: 'game:call_magic' })}
          onRestartGame={() => sendMessage({ type: 'room:restart_game' })}
          onBackToLobby={() => sendMessage({ type: 'room:back_to_lobby' })}
          onLeaveRoom={() => sendMessage({ type: 'room:leave' })}
          onOpenRules={() => setRulesModalOpen(true)}
        />
      ) : activeRoom && activeRoom.status === 'LOBBY' && profile ? (
        <TableLobbyView
          room={activeRoom}
          myUid={profile.uid}
          friendProfiles={friendProfiles}
          micEnabled={voice.micEnabled}
          speakerMuted={voice.speakerMuted}
          micError={voice.micError}
          onToggleMic={() => void voice.toggleMic()}
          onToggleSpeaker={() => voice.setSpeakerMuted((v) => !v)}
          onSetMicMode={(micMode: MicMode) => sendMessage({ type: 'room:set_mic_mode', micMode })}
          onSwitchSeat={(seatIndex) => sendMessage({ type: 'room:switch_seat', seatIndex })}
          onSetSeatTeam={(seatIndex, teamId) =>
            sendMessage({ type: 'room:set_seat_team', seatIndex, teamId })
          }
          onAddBot={(seatIndex) => sendMessage({ type: 'room:add_bot', seatIndex })}
          onRemoveBot={(seatIndex) => sendMessage({ type: 'room:remove_bot', seatIndex })}
          onInviteFriend={(targetUid, seatIndex) =>
            sendMessage({ type: 'room:invite_friend', targetUid, seatIndex })
          }
          onStartGame={() => sendMessage({ type: 'room:start_game' })}
          onLeaveRoom={() => sendMessage({ type: 'room:leave' })}
          onOpenFriendsModal={() => setProfileModalOpen(true)}
        />
      ) : (
        <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-10 space-y-12">
          {/* Hero & Create Table Split */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Showcase */}
            <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-[#D4AF37]/20 bg-gradient-to-br from-[#0F231C] via-[#0B1914] to-[#08120E] p-7 sm:p-9 relative overflow-hidden">
              <div className="space-y-4 relative z-10">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#D4AF37]">
                  202-Card Multiplayer Edition
                </p>
                <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white text-balance">
                  Tactical Draw Stacking, Team Hands &amp; Magic Calls
                </h1>
                <p className="text-sm sm:text-base text-[#B6C2BC] max-w-xl leading-relaxed">
                  Deal 10 cards from an exact 202-card deck across Brown, Pink, Orange, Black, and
                  Gold Power suites. Stack +2, +4, +6, and +8 penalties, share hands with teammates,
                  and hit MAGIC at 2 cards before the next turn.
                </p>
              </div>

              {/* Fanned Card Design Showcase */}
              <div className="my-8 flex items-center justify-center sm:justify-start gap-2 sm:gap-3 overflow-x-auto py-2">
                {SHOWCASE_CARDS.map((card, idx) => (
                  <div
                    key={card.id}
                    className="transition-transform duration-200 hover:-translate-y-2"
                    style={{ transform: `rotate(${(idx - 2) * 3}deg)` }}
                  >
                    <PlayingCard card={card} size="md" />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-white/10 text-xs text-[#A8B5AF]">
                <span>{connected ? 'Multiplayer Server Connected' : 'Connecting to Server…'}</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setRulesModalOpen(true)}
                  className="text-[#F7E08B] font-semibold hover:underline"
                >
                  Inspect 202-Card Deck &amp; Rules
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(true)}
                  className="text-[#F7E08B] font-semibold hover:underline"
                >
                  My UID: {profile?.uid ?? '--------'}
                </button>
              </div>
            </div>

            {/* Right Table Creation & Join Code Panel */}
            <div className="lg:col-span-5 rounded-2xl border border-white/12 bg-[#0E1D18] p-6 sm:p-7 flex flex-col justify-between gap-6">
              <form onSubmit={handleCreateRoom} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold text-white">Create a Table</h2>
                  <span className="text-xs text-[#A8B5AF]">2–10 Players</span>
                </div>

                <div>
                  <label htmlFor="table-name" className="block text-xs font-medium text-[#B6C2BC] mb-1.5">
                    Table Name
                  </label>
                  <input
                    id="table-name"
                    type="text"
                    maxLength={20}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder={`${profile?.displayName ?? 'Dipayan'}'s Table`}
                    className="w-full rounded-lg border border-white/15 bg-[#091310] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#B6C2BC] mb-1.5">Game Mode</span>
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#091310] border border-white/10">
                    <button
                      type="button"
                      onClick={() => handleModeChange('SOLO')}
                      className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors ${
                        mode === 'SOLO'
                          ? 'bg-[#D4AF37] text-[#141008]'
                          : 'text-[#A8B5AF] hover:text-white'
                      }`}
                    >
                      Solo Mode (2–10)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeChange('TEAM')}
                      className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors ${
                        mode === 'TEAM'
                          ? 'bg-[#D4AF37] text-[#141008]'
                          : 'text-[#A8B5AF] hover:text-white'
                      }`}
                    >
                      Team Mode (4–10)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="seat-count" className="block text-xs font-medium text-[#B6C2BC] mb-1.5">
                      Seats ({maxPlayers})
                    </label>
                    <select
                      id="seat-count"
                      value={maxPlayers}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setMaxPlayers(val);
                        if (teamCount > Math.floor(val / 2)) {
                          setTeamCount(Math.max(2, Math.floor(val / 2)));
                        }
                      }}
                      className="w-full rounded-lg border border-white/15 bg-[#091310] px-3 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                    >
                      {(mode === 'TEAM' ? [4, 5, 6, 7, 8, 9, 10] : [2, 3, 4, 5, 6, 7, 8, 9, 10]).map(
                        (n) => (
                          <option key={n} value={n}>
                            {n} Players
                          </option>
                        ),
                      )}
                    </select>
                  </div>

                  {mode === 'TEAM' ? (
                    <div>
                      <label htmlFor="team-count" className="block text-xs font-medium text-[#B6C2BC] mb-1.5">
                        Teams (2–5)
                      </label>
                      <select
                        id="team-count"
                        value={teamCount}
                        onChange={(e) => setTeamCount(Number(e.target.value))}
                        className="w-full rounded-lg border border-white/15 bg-[#091310] px-3 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                      >
                        {[2, 3, 4, 5]
                          .filter((t) => t <= Math.floor(maxPlayers / 2))
                          .map((t) => (
                            <option key={t} value={t}>
                              {t} Teams
                            </option>
                          ))}
                      </select>
                    </div>
                  ) : (
                    <div className="flex items-end">
                      <div className="w-full rounded-lg border border-white/10 bg-[#091310] px-3 py-2.5 text-xs text-[#A8B5AF]">
                        Open Mic Enabled
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!connected}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#141008] hover:bg-[#E4C252] disabled:opacity-40 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Create Table &amp; Enter Lobby
                </button>
              </form>

              <form onSubmit={handleJoinByCode} className="pt-4 border-t border-white/10 space-y-2">
                <label htmlFor="join-code" className="block text-xs font-medium text-[#B6C2BC]">
                  Join Existing Table by 6-Character Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="join-code"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. A7K9P2"
                    className="flex-1 rounded-lg border border-white/15 bg-[#091310] px-3.5 py-2 font-mono-tabular text-sm text-white uppercase focus:border-[#D4AF37] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!connected || joinCode.trim().length < 4}
                    className="rounded-lg border border-[#D4AF37]/40 bg-[#132620] px-4 py-2 text-sm font-semibold text-[#F7E08B] hover:bg-[#19332B] disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    Join Table
                  </button>
                </div>
              </form>
            </div>
          </section>

          {/* Open Multiplayer Tables Section */}
          <section id="open-tables" className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Active Multiplayer Tables</h2>
                <p className="text-xs text-[#A8B5AF]">
                  Join an open table or invite friends directly via their 8-digit UID.
                </p>
              </div>
              <button
                type="button"
                onClick={() => sendMessage({ type: 'room:list' })}
                className="rounded-lg border border-white/15 px-3.5 py-1.5 text-xs font-medium text-[#D6DDD9] hover:bg-white/5"
              >
                Refresh Tables
              </button>
            </div>

            {rooms.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0E1D18] p-8 text-center space-y-2">
                <Users className="w-6 h-6 text-[#D4AF37] mx-auto" />
                <p className="text-sm font-medium text-white">No open tables right now</p>
                <p className="text-xs text-[#A8B5AF]">
                  Create a Solo or Team table above and invite friends or add CPU seats to start playing.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {rooms.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-white/12 bg-[#0E1D18] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-lg font-bold text-white truncate">
                          {r.name}
                        </h3>
                        <span className="font-mono-tabular text-xs font-semibold text-[#F7E08B]">
                          {r.id}
                        </span>
                      </div>
                      <p className="text-xs text-[#A8B5AF]">
                        {r.mode === 'TEAM' ? `Team Mode · ${r.teamCount} Teams` : 'Solo Mode'} · Host:{' '}
                        {r.hostName}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-white/10">
                      <span className="font-mono-tabular text-xs text-[#D6DDD9]">
                        {r.occupiedCount}/{r.maxPlayers} Seated · {r.status}
                      </span>
                      <button
                        type="button"
                        disabled={r.status !== 'LOBBY' || r.occupiedCount >= r.maxPlayers}
                        onClick={() => sendMessage({ type: 'room:join', roomId: r.id })}
                        className="rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-semibold text-[#141008] disabled:opacity-40 hover:bg-[#E4C252]"
                      >
                        {r.status === 'LOBBY' ? 'Join Seat' : 'In Match'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      )}

      {/* Incoming Friend Seat Invites */}
      {invites.length > 0 && (
        <div className="fixed bottom-4 left-4 z-50 w-full max-w-sm space-y-2">
          {invites.map((inv) => (
            <div
              key={inv.id}
              className="rounded-xl border border-[#D4AF37] bg-[#0F1E19] p-4 shadow-2xl space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <Bell className="w-4 h-4 text-[#F7E08B] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-white">
                    {inv.fromName} invited you to {inv.roomName}
                  </p>
                  <p className="text-[#A8B5AF] mt-0.5">
                    {inv.mode === 'TEAM' ? 'Team Mode' : 'Solo Mode'} · Seat {inv.seatIndex + 1}
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInvites((prev) => prev.filter((i) => i.id !== inv.id))}
                  className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#D6DDD9]"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sendMessage({
                      type: 'room:join',
                      roomId: inv.roomId,
                      preferredSeatIndex: inv.seatIndex,
                    });
                    setInvites((prev) => prev.filter((i) => i.id !== inv.id));
                  }}
                  className="rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-semibold text-[#141008]"
                >
                  Join Seat {inv.seatIndex + 1}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed top-16 right-4 z-50 space-y-2 max-w-xs w-full pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-lg backdrop-blur-md ${
                t.level === 'error'
                  ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
                  : t.level === 'success'
                    ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100'
                    : 'border-[#D4AF37]/40 bg-[#0F1E19]/95 text-[#F4EFE6]'
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
      )}

      {/* Modals */}
      {profile && (
        <ProfileFriendsModal
          open={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
          profile={profile}
          friendProfiles={friendProfiles}
          onUpdateProfile={(displayName: string, avatar: PlayerAvatar) =>
            sendMessage({ type: 'profile:update', displayName, avatar })
          }
          onSendFriendRequest={(targetUid: string) =>
            sendMessage({ type: 'friend:request', targetUid })
          }
          onRespondFriendRequest={(fromUid: string, accept: boolean) =>
            sendMessage({ type: 'friend:respond', fromUid, accept })
          }
          onRemoveFriend={(targetUid: string) =>
            sendMessage({ type: 'friend:remove', targetUid })
          }
        />
      )}

      <DeckRulesModal open={rulesModalOpen} onClose={() => setRulesModalOpen(false)} />
    </div>
  );
}

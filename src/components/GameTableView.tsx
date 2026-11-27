import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Crown,
  Eye,
  LogOut,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CARD_COLORS } from '../shared/deck.ts';
import { cardRequiresColorChoice, isCardPlayable } from '../shared/rules.ts';
import type { Card, CardColor, MicMode, PublicGamePlayerView, RoomStateView } from '../shared/types.ts';
import { soundEngine } from '../utils/sound.ts';
import { AvatarBadge } from './AvatarBadge.tsx';
import { CardBack, PlayingCard, SuitEmblem } from './PlayingCard.tsx';

interface GameTableViewProps {
  room: RoomStateView;
  myUid: string;
  micEnabled: boolean;
  speakerMuted: boolean;
  sfxMuted: boolean;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onToggleSfx: () => void;
  onSetMicMode: (mode: MicMode) => void;
  onPlayCard: (cardId: string, chosenColor?: CardColor) => void;
  onDraw: () => void;
  onCallMagic: () => void;
  onRestartGame: () => void;
  onBackToLobby: () => void;
  onLeaveRoom: () => void;
  onOpenRules: () => void;
}

const ACTIVE_COLOR_META: Record<
  CardColor,
  { label: string; bg: string; border: string; text: string }
> = {
  BROWN: {
    label: 'Brown',
    bg: 'bg-[#6E3B23]',
    border: 'border-[#C9855F]',
    text: 'text-[#F5D9C8]',
  },
  PINK: {
    label: 'Pink',
    bg: 'bg-[#C9226B]',
    border: 'border-[#F472B6]',
    text: 'text-[#FCE7F3]',
  },
  ORANGE: {
    label: 'Orange',
    bg: 'bg-[#D95314]',
    border: 'border-[#FB923C]',
    text: 'text-[#FFEDD5]',
  },
  BLACK: {
    label: 'Black',
    bg: 'bg-[#1D232B]',
    border: 'border-[#94A3B8]',
    text: 'text-[#F1F5F9]',
  },
};

const TEAM_BADGES = [
  'text-amber-300 border-amber-400/35 bg-amber-500/10',
  'text-rose-300 border-rose-400/35 bg-rose-500/10',
  'text-emerald-300 border-emerald-400/35 bg-emerald-500/10',
  'text-sky-300 border-sky-400/35 bg-sky-500/10',
  'text-violet-300 border-violet-400/35 bg-violet-500/10',
];

function sortHandCards(cards: Card[]): Card[] {
  const colorOrder: Record<string, number> = {
    BROWN: 1,
    PINK: 2,
    ORANGE: 3,
    BLACK: 4,
    GOLD: 5,
    WILD: 6,
  };
  return [...cards].sort((a, b) => {
    const ca = colorOrder[a.suiteColor] ?? 9;
    const cb = colorOrder[b.suiteColor] ?? 9;
    if (ca !== cb) return ca - cb;
    if (a.type === 'NUMBER' && b.type === 'NUMBER') {
      return (a.number ?? 0) - (b.number ?? 0);
    }
    if (a.type === 'NUMBER') return -1;
    if (b.type === 'NUMBER') return 1;
    return a.type.localeCompare(b.type);
  });
}

export function GameTableView({
  room,
  myUid,
  micEnabled,
  speakerMuted,
  sfxMuted,
  onToggleMic,
  onToggleSpeaker,
  onToggleSfx,
  onSetMicMode,
  onPlayCard,
  onDraw,
  onCallMagic,
  onRestartGame,
  onBackToLobby,
  onLeaveRoom,
  onOpenRules,
}: GameTableViewProps) {
  const game = room.game;
  const [pendingWildCard, setPendingWildCard] = useState<Card | null>(null);
  const [sortedHand, setSortedHand] = useState(true);
  const [inspectTeammateUid, setInspectTeammateUid] = useState<string | null>(null);
  const prevTurnRef = useRef<number | null>(null);
  const prevWinnerRef = useRef<string | null>(null);

  useEffect(() => {
    if (!game) return;
    if (prevTurnRef.current !== null && prevTurnRef.current !== game.turnNumber) {
      if (game.topCard.suiteColor === 'GOLD' || game.topCard.type !== 'NUMBER') {
        soundEngine.playPower();
      } else {
        soundEngine.playCardSnap();
      }
    }
    prevTurnRef.current = game.turnNumber;
  }, [game]);

  useEffect(() => {
    if (!game) return;
    if (game.winnerUid && prevWinnerRef.current !== game.winnerUid) {
      soundEngine.playWin();
    }
    prevWinnerRef.current = game.winnerUid;
  }, [game]);

  const myPlayer = useMemo(
    () => game?.players.find((p) => p.uid === myUid) ?? null,
    [game, myUid],
  );

  const myHand = useMemo(() => {
    const raw = myPlayer?.visibleHand ?? [];
    return sortedHand ? sortHandCards(raw) : raw;
  }, [myPlayer, sortedHand]);

  if (!game || !myPlayer) return null;

  const isHost = room.hostUid === myUid;
  const activePlayer = game.players[game.currentTurnSeat];
  const isMyTurn = activePlayer?.uid === myUid && !game.winnerUid;
  const activeColorMeta = ACTIVE_COLOR_META[game.activeColor];

  // Rotate player list so other players sit around the top/sides and "me" is anchored at bottom
  const myIdx = game.players.findIndex((p) => p.uid === myUid);
  const otherPlayers: PublicGamePlayerView[] = [];
  for (let offset = 1; offset < game.players.length; offset++) {
    otherPlayers.push(game.players[(myIdx + offset) % game.players.length]);
  }

  const teammates = otherPlayers.filter(
    (p) => game.mode === 'TEAM' && p.teamId !== null && p.teamId === myPlayer.teamId,
  );
  const inspectedTeammate =
    teammates.find((t) => t.uid === inspectTeammateUid) ?? teammates[0] ?? null;

  const myMagicActive =
    !game.winnerUid &&
    myHand.length <= 2 &&
    myHand.length > 0 &&
    !myPlayer.calledMagic;

  const hasAnyPlayableCard = myHand.some(
    (c) =>
      isCardPlayable(
        c,
        myHand.length,
        game.topCard,
        game.activeColor,
        game.drawStack,
        game.stackTier,
      ).valid,
  );

  const handleCardClick = (card: Card) => {
    if (!isMyTurn) return;
    const check = isCardPlayable(
      card,
      myHand.length,
      game.topCard,
      game.activeColor,
      game.drawStack,
      game.stackTier,
    );
    if (!check.valid) return;

    if (cardRequiresColorChoice(card)) {
      setPendingWildCard(card);
    } else {
      onPlayCard(card.id);
    }
  };

  const handleMagicClick = () => {
    soundEngine.playMagic();
    onCallMagic();
  };

  const winnerPlayer = game.winnerUid
    ? game.players.find((p) => p.uid === game.winnerUid) ?? null
    : null;

  return (
    <div className="relative min-h-[calc(100vh-57px)] flex flex-col justify-between overflow-hidden">
      {/* Luxury Table Felt Backdrop */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <img
          src="/src/assets/images/magic_table_felt_1795813628333.jpg"
          alt="Emerald felt card table"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#07120E]/85 via-[#0B221B]/55 to-[#06100D]/95" />
      </div>

      {/* Compact Table HUD Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#081310]/85 px-4 sm:px-6 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-base font-bold text-[#F7E08B] truncate">
            {room.name}
          </span>
          <span className="text-xs text-[#A8B5AF] whitespace-nowrap">
            {game.mode === 'TEAM' ? `Team Mode · ${game.teamCount} Teams` : 'Solo Mode'} · Room{' '}
            <span className="font-mono-tabular text-white">{room.id}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mic Controls */}
          <button
            type="button"
            onClick={onToggleMic}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              micEnabled
                ? 'bg-emerald-600 text-white'
                : 'border border-white/15 bg-[#0F1E19] text-[#D6DDD9] hover:bg-white/5'
            }`}
          >
            {micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
            {micEnabled ? 'Mic On' : 'Mic Off'}
            <span className="text-[11px] opacity-80">
              ({room.micMode === 'PRIVATE_TEAM' ? 'Team' : 'Open'})
            </span>
          </button>

          {game.mode === 'TEAM' && isHost && (
            <button
              type="button"
              onClick={() =>
                onSetMicMode(room.micMode === 'PRIVATE_TEAM' ? 'OPEN_ALL' : 'PRIVATE_TEAM')
              }
              className="rounded-lg border border-white/15 bg-[#0F1E19] px-2.5 py-1.5 text-xs text-[#F7E08B] hover:bg-white/5 whitespace-nowrap shrink-0"
            >
              Switch to {room.micMode === 'PRIVATE_TEAM' ? 'Open Mic' : 'Team Mic'}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSpeaker}
            title={speakerMuted ? 'Unmute Voice Audio' : 'Mute Voice Audio'}
            className="rounded-lg border border-white/15 bg-[#0F1E19] p-1.5 text-[#D6DDD9] hover:bg-white/5"
          >
            {speakerMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleSfx}
            className="rounded-lg border border-white/15 bg-[#0F1E19] px-2.5 py-1.5 text-xs text-[#D6DDD9] hover:bg-white/5 whitespace-nowrap shrink-0"
          >
            SFX: {sfxMuted ? 'Off' : 'On'}
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0F1E19] px-2.5 py-1.5 text-xs text-[#D6DDD9] hover:bg-white/5 whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#D4AF37]" />
            Rules
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0F1E19] px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-950/40 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave
          </button>
        </div>
      </div>

      {/* Main Arena: Seats + Center Table + Action Log */}
      <div className="relative z-10 flex-1 grid grid-cols-1 xl:grid-cols-[1fr_280px] gap-4 px-4 sm:px-6 py-4">
        <div className="flex flex-col justify-between gap-4">
          {/* Opponents & Teammates Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
            {otherPlayers.map((p) => {
              const isActing = activePlayer?.uid === p.uid && !game.winnerUid;
              const isTeammate =
                game.mode === 'TEAM' && p.teamId !== null && p.teamId === myPlayer.teamId;
              const teamClass =
                p.teamId !== null ? TEAM_BADGES[p.teamId % TEAM_BADGES.length] : '';

              return (
                <div
                  key={p.uid}
                  className={`rounded-xl border p-3 transition-colors backdrop-blur-sm ${
                    isActing
                      ? 'border-[#F7E08B] bg-[#162D24]/95 shadow-[0_0_20px_rgba(212,175,55,0.22)]'
                      : 'border-white/12 bg-[#0B1813]/85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-mono-tabular text-[11px] text-[#A8B5AF]">
                      Seat {p.seatIndex + 1}
                    </span>
                    {game.mode === 'TEAM' && p.teamId !== null && (
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${teamClass}`}>
                        T{p.teamId + 1}
                        {isTeammate ? ' · Ally' : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <AvatarBadge
                      avatar={p.avatar}
                      displayName={p.displayName}
                      size="sm"
                      speaking={p.speaking}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white">{p.displayName}</p>
                      <p className="font-mono-tabular text-xs text-[#F7E08B]">
                        {p.cardCount} {p.cardCount === 1 ? 'card' : 'cards'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                    {isActing ? (
                      <span className="font-semibold text-[#F7E08B]">PLAYING TURN</span>
                    ) : (
                      <span className="text-[#7E8D86]">{p.isBot ? 'CPU' : p.connected ? 'Ready' : 'Offline'}</span>
                    )}

                    {p.calledMagic && p.cardCount <= 2 && (
                      <span className="font-bold text-amber-300">MAGIC CALLED</span>
                    )}
                    {p.magicPending && !p.calledMagic && p.cardCount <= 2 && (
                      <span className="font-bold text-rose-400">NO MAGIC!</span>
                    )}
                  </div>

                  {isTeammate && p.visibleHand && (
                    <button
                      type="button"
                      onClick={() => setInspectTeammateUid(p.uid)}
                      className="mt-2 w-full inline-flex items-center justify-center gap-1 rounded border border-white/15 bg-white/5 py-1 text-[11px] font-medium text-[#D6DDD9] hover:bg-white/10"
                    >
                      <Eye className="w-3 h-3 text-[#D4AF37]" />
                      View Ally Hand
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Center Battle Zone */}
          <div className="flex flex-col items-center justify-center gap-5 py-2">
            {/* Status Telemetry Strip: Active Color, Direction, Stack Count */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              {/* Active Color */}
              <div
                className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 ${activeColorMeta.bg} ${activeColorMeta.border} ${activeColorMeta.text}`}
              >
                <SuitEmblem color={game.activeColor} className="w-4 h-4" />
                <span className="text-xs font-semibold tracking-wide">
                  Active Color: {activeColorMeta.label}
                </span>
              </div>

              {/* Direction */}
              <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#0C1B16]/90 px-3.5 py-2 text-xs font-medium text-[#E2E8E5]">
                <ArrowLeftRight className="w-4 h-4 text-[#D4AF37]" />
                <span>
                  {game.direction === 1 ? 'Clockwise →' : 'Counter-Clockwise ←'}
                </span>
              </div>

              {/* Draw Stack Alert */}
              {game.drawStack > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-400 bg-amber-950/85 px-4 py-2 text-xs font-bold text-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.3)]">
                  <span>
                    Draw Stack: +{game.drawStack} (Tier +{game.stackTier} ·{' '}
                    {game.stackTier === 8
                      ? 'Max Limit!'
                      : `Stack +${game.stackTier} or +${(game.stackTier ?? 2) + 2}`}
                    )
                  </span>
                </div>
              )}
            </div>

            {/* Draw Pile + Top Card */}
            <div className="flex items-center justify-center gap-6 sm:gap-10">
              <div className="flex flex-col items-center gap-1.5">
                <CardBack
                  size="lg"
                  onClick={isMyTurn ? onDraw : undefined}
                  label={
                    isMyTurn
                      ? game.drawStack > 0
                        ? `Draw +${game.drawStack}`
                        : 'Draw 1'
                      : undefined
                  }
                />
                <span className="font-mono-tabular text-xs text-[#A8B5AF]">
                  Draw Pile: {game.drawPileCount}
                </span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <div key={game.topCard.id} className="animate-card-enter">
                  <PlayingCard card={game.topCard} size="lg" />
                </div>
                <span className="font-mono-tabular text-xs text-[#A8B5AF]">
                  Discard Pile: {game.discardCount}
                </span>
              </div>
            </div>

            {/* Teammate Visible Hand Strip (Team Mode) */}
            {game.mode === 'TEAM' && inspectedTeammate && inspectedTeammate.visibleHand && (
              <div className="w-full max-w-3xl rounded-xl border border-white/15 bg-[#091612]/85 px-4 py-3 backdrop-blur-sm">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-[#F7E08B]">
                    Teammate Hand · {inspectedTeammate.displayName} (Seat {inspectedTeammate.seatIndex + 1})
                  </span>
                  {teammates.length > 1 && (
                    <div className="flex gap-1.5">
                      {teammates.map((t) => (
                        <button
                          key={t.uid}
                          type="button"
                          onClick={() => setInspectTeammateUid(t.uid)}
                          className={`px-2 py-0.5 rounded text-[11px] ${
                            t.uid === inspectedTeammate.uid
                              ? 'bg-[#D4AF37] text-[#141008] font-semibold'
                              : 'bg-white/5 text-[#A8B5AF] hover:text-white'
                          }`}
                        >
                          {t.displayName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {sortHandCards(inspectedTeammate.visibleHand).map((c) => (
                    <PlayingCard key={c.id} card={c} size="xs" />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Live Match Feed */}
        <aside className="hidden xl:flex flex-col rounded-xl border border-white/12 bg-[#081310]/85 backdrop-blur-sm overflow-hidden max-h-[460px]">
          <div className="border-b border-white/10 px-4 py-3 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
              Table Activity
            </h3>
            <span className="font-mono-tabular text-xs text-[#A8B5AF]">
              Turn {game.turnNumber}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
            {[...game.logs].reverse().map((log) => (
              <div
                key={log.id}
                className={`rounded-lg px-2.5 py-2 leading-relaxed ${
                  log.kind === 'PENALTY'
                    ? 'bg-rose-950/50 text-rose-200 border border-rose-500/25'
                    : log.kind === 'MAGIC'
                      ? 'bg-amber-950/50 text-amber-200 border border-amber-400/30'
                      : log.kind === 'WIN'
                        ? 'bg-emerald-950/60 text-emerald-200 border border-emerald-400/35 font-semibold'
                        : 'bg-white/5 text-[#D6DDD9]'
                }`}
              >
                {log.text}
              </div>
            ))}
          </div>
        </aside>
      </div>

      {/* Bottom Dock: Player Hand & Action Controls */}
      <div className="relative z-10 border-t border-[#D4AF37]/25 bg-[#081310]/95 px-4 sm:px-6 py-4 backdrop-blur-md">
        <div className="mx-auto max-w-7xl space-y-3">
          {/* Player Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AvatarBadge
                avatar={myPlayer.avatar}
                displayName={myPlayer.displayName}
                size="sm"
                speaking={myPlayer.speaking}
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">
                    {myPlayer.displayName} (Seat {myPlayer.seatIndex + 1})
                  </span>
                  {isMyTurn ? (
                    <span className="rounded bg-[#D4AF37] px-2 py-0.5 text-[11px] font-bold text-[#141008]">
                      YOUR TURN
                    </span>
                  ) : (
                    <span className="text-xs text-[#A8B5AF]">
                      Waiting for {activePlayer?.displayName}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#A8B5AF]">
                  <span className="font-mono-tabular text-white">{myHand.length}</span> cards in hand
                  {myHand.length <= 2 && ' · 2-Card Rule: Only Number Cards (1–15) allowed'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSortedHand((v) => !v)}
                className="rounded-lg border border-white/15 bg-[#0F1E19] px-3 py-2 text-xs font-medium text-[#D6DDD9] hover:bg-white/5 whitespace-nowrap"
              >
                {sortedHand ? 'Sorted: Color' : 'Sort Hand'}
              </button>

              {/* MAGIC Button */}
              <button
                type="button"
                onClick={handleMagicClick}
                disabled={!myMagicActive}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold tracking-wide transition-all whitespace-nowrap ${
                  myMagicActive
                    ? 'bg-gradient-to-r from-[#F7E08B] to-[#D4AF37] text-[#141008] shadow-[0_0_24px_rgba(247,224,139,0.55)] ring-2 ring-[#F7E08B]'
                    : myPlayer.calledMagic && myHand.length <= 2
                      ? 'border border-emerald-400/40 bg-emerald-950/60 text-emerald-300'
                      : 'border border-white/10 bg-[#0F1E19] text-[#6E7D77] opacity-60 cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                {myPlayer.calledMagic && myHand.length <= 2 ? 'MAGIC CALLED' : 'MAGIC!'}
              </button>

              {/* Draw / Accept Penalty Button */}
              <button
                type="button"
                onClick={onDraw}
                disabled={!isMyTurn}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isMyTurn && (game.drawStack > 0 || !hasAnyPlayableCard)
                    ? 'bg-amber-500 text-[#141008] hover:bg-amber-400'
                    : isMyTurn
                      ? 'border border-[#D4AF37]/40 bg-[#132620] text-[#F7E08B] hover:bg-[#19332B]'
                      : 'border border-white/10 bg-[#0F1E19] text-[#6E7D77] cursor-not-allowed'
                }`}
              >
                {game.drawStack > 0 ? `Accept +${game.drawStack} Penalty` : 'Draw 1 & Pass'}
              </button>
            </div>
          </div>

          {/* Player's Hand Cards */}
          <div className="flex items-end gap-2 overflow-x-auto pt-3 pb-1">
            {myHand.map((card) => {
              const check = isCardPlayable(
                card,
                myHand.length,
                game.topCard,
                game.activeColor,
                game.drawStack,
                game.stackTier,
              );
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  playable={isMyTurn && check.valid}
                  dimmed={isMyTurn && !check.valid}
                  restrictedReason={check.reason}
                  onClick={() => handleCardClick(card)}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Wild / Gold Color Picker Modal */}
      {pendingWildCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-xl border border-[#D4AF37]/35 bg-[#0F1E19] p-6 text-center space-y-5 shadow-2xl">
            <h3 className="font-display text-xl font-bold text-white">Choose Next Active Color</h3>
            <div className="grid grid-cols-2 gap-3">
              {CARD_COLORS.map((color) => {
                const meta = ACTIVE_COLOR_META[color];
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => {
                      const cardId = pendingWildCard.id;
                      setPendingWildCard(null);
                      onPlayCard(cardId, color);
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-4 text-sm font-bold transition-transform hover:scale-[1.02] ${meta.bg} ${meta.border} ${meta.text}`}
                  >
                    <SuitEmblem color={color} className="w-4 h-4" />
                    {meta.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPendingWildCard(null)}
              className="text-xs text-[#A8B5AF] hover:text-white"
            >
              Cancel Card Selection
            </button>
          </div>
        </div>
      )}

      {/* Victory Overlay */}
      {game.winnerUid && winnerPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[#D4AF37]/45 bg-[#0F1E19] p-7 text-center space-y-5 shadow-2xl">
            <img
              src="/src/assets/images/magic_gold_emblem_1795813629189.jpg"
              alt="Dipayan Magic Cards Victory Crest"
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-full mx-auto object-cover border border-[#D4AF37]/50"
            />

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#F7E08B]">
                <Crown className="w-4 h-4" />
                Match Complete
              </div>
              <h2 className="font-display text-3xl font-bold text-white">
                {game.mode === 'TEAM' && game.winnerTeamId !== null
                  ? `Team ${game.winnerTeamId + 1} Wins!`
                  : `${winnerPlayer.displayName} Wins!`}
              </h2>
              <p className="text-sm text-[#A8B5AF]">
                {winnerPlayer.displayName} reached 0 cards in {game.turnNumber} turns.
              </p>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#0A1411] divide-y divide-white/10 text-left text-xs">
              {game.players.map((p) => (
                <div key={p.uid} className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="font-medium text-white">
                    {p.displayName}
                    {game.mode === 'TEAM' && p.teamId !== null ? ` · Team ${p.teamId + 1}` : ''}
                  </span>
                  <span className="font-mono-tabular text-[#F7E08B]">
                    {p.cardCount} cards left
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {isHost ? (
                <>
                  <button
                    type="button"
                    onClick={onRestartGame}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#141008] hover:bg-[#E4C252]"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={onBackToLobby}
                    className="rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-[#D6DDD9] hover:bg-white/5"
                  >
                    Back to Lobby
                  </button>
                </>
              ) : (
                <p className="text-xs text-[#A8B5AF]">Waiting for host to start next round…</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

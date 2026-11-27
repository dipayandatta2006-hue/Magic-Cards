import { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  LogOut,
  Mic,
  MicOff,
  Play,
  Shield,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MicMode, PublicProfile, RoomStateView } from '../shared/types.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

interface TableLobbyViewProps {
  room: RoomStateView;
  myUid: string;
  friendProfiles: PublicProfile[];
  micEnabled: boolean;
  speakerMuted: boolean;
  micError: string | null;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onSetMicMode: (mode: MicMode) => void;
  onSwitchSeat: (seatIndex: number) => void;
  onSetSeatTeam: (seatIndex: number, teamId: number) => void;
  onAddBot: (seatIndex: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onInviteFriend: (targetUid: string, seatIndex: number) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onOpenFriendsModal: () => void;
}

const TEAM_COLORS = [
  { name: 'Team 1 · Amber', text: 'text-amber-300', border: 'border-amber-400/35', bg: 'bg-amber-500/10' },
  { name: 'Team 2 · Rose', text: 'text-rose-300', border: 'border-rose-400/35', bg: 'bg-rose-500/10' },
  { name: 'Team 3 · Emerald', text: 'text-emerald-300', border: 'border-emerald-400/35', bg: 'bg-emerald-500/10' },
  { name: 'Team 4 · Sky', text: 'text-sky-300', border: 'border-sky-400/35', bg: 'bg-sky-500/10' },
  { name: 'Team 5 · Violet', text: 'text-violet-300', border: 'border-violet-400/35', bg: 'bg-violet-500/10' },
];

export function TableLobbyView({
  room,
  myUid,
  friendProfiles,
  micEnabled,
  speakerMuted,
  micError,
  onToggleMic,
  onToggleSpeaker,
  onSetMicMode,
  onSwitchSeat,
  onSetSeatTeam,
  onAddBot,
  onRemoveBot,
  onInviteFriend,
  onStartGame,
  onLeaveRoom,
  onOpenFriendsModal,
}: TableLobbyViewProps) {
  const [inviteSeatIndex, setInviteSeatIndex] = useState<number | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const isHost = room.hostUid === myUid;
  const occupiedCount = room.seats.filter((s) => s.occupantUid !== null).length;
  const minPlayers = room.mode === 'TEAM' ? 4 : 2;
  const distinctTeams = new Set(
    room.seats.filter((s) => s.occupantUid !== null).map((s) => s.teamId),
  ).size;
  const canStart =
    occupiedCount >= minPlayers && (room.mode === 'SOLO' || distinctTeams >= 2);

  const onlineFriends = friendProfiles.filter((f) => f.online);

  const handleCopyCode = () => {
    void navigator.clipboard?.writeText(room.id);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-6">
      {/* Table Header Card */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 rounded-xl border border-[#D4AF37]/25 bg-[#0F1E19] p-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-bold text-white">{room.name}</h1>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#0A1411] px-3 py-1 font-mono-tabular text-xs font-semibold text-[#F7E08B] hover:bg-[#D4AF37]/10"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              Room {room.id}
            </button>
          </div>
          <p className="text-sm text-[#A8B5AF]">
            {room.mode === 'TEAM'
              ? `Team Mode · ${room.teamCount} Teams · ${occupiedCount}/${room.maxPlayers} Seated (Min 4)`
              : `Solo Mode · ${occupiedCount}/${room.maxPlayers} Seated (Min 2)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Voice Controls */}
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#0A1411] px-3 py-1.5">
            <button
              type="button"
              onClick={onToggleMic}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                micEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white/5 text-[#D6DDD9] hover:bg-white/10'
              }`}
            >
              {micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              {micEnabled ? 'Mic Live' : 'Mic Muted'}
            </button>

            <button
              type="button"
              onClick={onToggleSpeaker}
              aria-label={speakerMuted ? 'Unmute table audio' : 'Mute table audio'}
              className="rounded-md p-1.5 text-[#A8B5AF] hover:bg-white/5 hover:text-white"
            >
              {speakerMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>

            {room.mode === 'TEAM' ? (
              isHost ? (
                <div className="flex items-center gap-1 border-l border-white/10 pl-2">
                  <button
                    type="button"
                    onClick={() => onSetMicMode('PRIVATE_TEAM')}
                    className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
                      room.micMode === 'PRIVATE_TEAM'
                        ? 'bg-[#D4AF37] text-[#141008]'
                        : 'text-[#A8B5AF] hover:text-white'
                    }`}
                  >
                    Private Team Mic
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetMicMode('OPEN_ALL')}
                    className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
                      room.micMode === 'OPEN_ALL'
                        ? 'bg-[#D4AF37] text-[#141008]'
                        : 'text-[#A8B5AF] hover:text-white'
                    }`}
                  >
                    Open Mic
                  </button>
                </div>
              ) : (
                <span className="border-l border-white/10 pl-2 text-xs text-[#F7E08B] whitespace-nowrap">
                  {room.micMode === 'PRIVATE_TEAM' ? 'Private Team Mic' : 'All-Players Open Mic'}
                </span>
              )
            ) : (
              <span className="border-l border-white/10 pl-2 text-xs text-[#A8B5AF] whitespace-nowrap">
                All-Players Open Mic
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-2 text-sm font-medium text-[#D6DDD9] hover:bg-white/5 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Leave Table
          </button>

          {isHost && (
            <button
              type="button"
              onClick={onStartGame}
              disabled={!canStart}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2 text-sm font-semibold text-[#141008] disabled:opacity-40 hover:bg-[#E4C252] transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4" />
              Start Match
            </button>
          )}
        </div>
      </div>

      {micError && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200">
          {micError}
        </div>
      )}

      {/* Fixed Seats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {room.seats.map((seat) => {
          const isOccupied = seat.occupantUid !== null;
          const isMe = seat.occupantUid === myUid;
          const isSeatHost = seat.occupantUid === room.hostUid;
          const teamTheme =
            room.mode === 'TEAM' && seat.teamId !== null
              ? TEAM_COLORS[seat.teamId % TEAM_COLORS.length]
              : null;

          return (
            <div
              key={seat.seatIndex}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                isMe
                  ? 'border-[#D4AF37] bg-[#132620]'
                  : isOccupied
                    ? 'border-white/15 bg-[#0F1E19]'
                    : 'border-dashed border-white/15 bg-[#0B1612]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-tabular font-semibold text-[#A8B5AF]">
                    Seat {seat.seatIndex + 1}
                  </span>
                  {teamTheme && (
                    <span className={`font-medium ${teamTheme.text}`}>
                      {teamTheme.name}
                    </span>
                  )}
                </div>

                {isOccupied ? (
                  <div className="flex items-center gap-3">
                    <AvatarBadge
                      avatar={seat.avatar}
                      displayName={seat.displayName ?? 'Player'}
                      speaking={seat.speaking}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-white">
                          {seat.displayName}
                        </p>
                        {isSeatHost && (
                          <Crown className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" aria-label="Table Host" />
                        )}
                      </div>
                      <p className="font-mono-tabular text-xs text-[#A8B5AF] truncate">
                        {seat.isBot
                          ? 'CPU Player'
                          : isMe
                            ? 'You'
                            : seat.connected
                              ? 'Connected'
                              : 'Reconnecting'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="py-2 text-center">
                    <p className="text-xs text-[#7E8D86]">Open Table Seat</p>
                  </div>
                )}
              </div>

              {/* Seat Actions */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                {room.mode === 'TEAM' && (isHost || isMe) && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#A8B5AF] flex items-center gap-1">
                      <Shield className="w-3 h-3" /> Team
                    </span>
                    <select
                      aria-label={`Assign team for seat ${seat.seatIndex + 1}`}
                      value={seat.teamId ?? 0}
                      onChange={(e) => onSetSeatTeam(seat.seatIndex, Number(e.target.value))}
                      className="rounded border border-white/15 bg-[#0A1411] px-2 py-1 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                    >
                      {Array.from({ length: room.teamCount }, (_, t) => (
                        <option key={t} value={t}>
                          Team {t + 1}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {!isOccupied && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSwitchSeat(seat.seatIndex)}
                      className="flex-1 rounded-lg border border-white/15 bg-[#0A1411] px-2.5 py-1.5 text-xs font-medium text-[#D6DDD9] hover:border-[#D4AF37]/50 hover:text-white transition-colors whitespace-nowrap"
                    >
                      Sit Here
                    </button>
                    <button
                      type="button"
                      onClick={() => setInviteSeatIndex(seat.seatIndex)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-2.5 py-1.5 text-xs font-medium text-[#F7E08B] hover:bg-[#D4AF37]/20 transition-colors whitespace-nowrap"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Invite
                    </button>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => onAddBot(seat.seatIndex)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#0A1411] px-2.5 py-1.5 text-xs font-medium text-[#A8B5AF] hover:text-white transition-colors whitespace-nowrap"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        + CPU
                      </button>
                    )}
                  </div>
                )}

                {isOccupied && seat.isBot && isHost && (
                  <button
                    type="button"
                    onClick={() => onRemoveBot(seat.seatIndex)}
                    className="w-full rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-[#A8B5AF] hover:border-rose-500/40 hover:text-rose-300 transition-colors"
                  >
                    Remove CPU Bot
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Invite Friend to Seat Modal */}
      {inviteSeatIndex !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[#D4AF37]/30 bg-[#0F1E19] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                Invite Friend to Seat {inviteSeatIndex + 1}
              </h3>
              <button
                type="button"
                onClick={() => setInviteSeatIndex(null)}
                className="text-xs text-[#A8B5AF] hover:text-white"
              >
                Close
              </button>
            </div>

            {onlineFriends.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-[#0A1411] p-5 text-center space-y-3">
                <Users className="w-6 h-6 text-[#D4AF37] mx-auto" />
                <p className="text-sm text-[#D6DDD9]">No friends are currently online.</p>
                <p className="text-xs text-[#A8B5AF]">
                  Add friends using their 8-digit UID or share Room Code <span className="font-mono-tabular text-[#F7E08B]">{room.id}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setInviteSeatIndex(null);
                    onOpenFriendsModal();
                  }}
                  className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#141008]"
                >
                  Open Friends & UID Panel
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#0A1411] max-h-72 overflow-y-auto">
                {onlineFriends.map((friend) => (
                  <div key={friend.uid} className="flex items-center justify-between px-4 py-3">
                    <div className="flex items-center gap-3">
                      <AvatarBadge avatar={friend.avatar} displayName={friend.displayName} size="sm" />
                      <div>
                        <p className="text-sm font-medium text-white">{friend.displayName}</p>
                        <p className="font-mono-tabular text-xs text-[#A8B5AF]">UID {friend.uid}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onInviteFriend(friend.uid, inviteSeatIndex);
                        setInviteSeatIndex(null);
                      }}
                      className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-semibold text-[#141008] hover:bg-[#E4C252]"
                    >
                      Invite
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import type {
  CardColor,
  GameMode,
  MicMode,
  PlayerAvatar,
  PlayerProfile,
  PublicProfile,
  RoomInvite,
  RoomStateView,
  RoomSummary,
} from './types.ts';

export type ClientMessage =
  | { type: 'auth:hello'; uid?: string; displayName?: string }
  | { type: 'profile:update'; displayName: string; avatar: PlayerAvatar }
  | { type: 'friend:request'; targetUid: string }
  | { type: 'friend:respond'; fromUid: string; accept: boolean }
  | { type: 'friend:remove'; targetUid: string }
  | { type: 'room:list' }
  | {
      type: 'room:create';
      name: string;
      mode: GameMode;
      maxPlayers: number;
      teamCount: number;
    }
  | { type: 'room:join'; roomId: string; preferredSeatIndex?: number }
  | { type: 'room:leave' }
  | { type: 'room:switch_seat'; seatIndex: number }
  | { type: 'room:set_seat_team'; seatIndex: number; teamId: number }
  | { type: 'room:add_bot'; seatIndex: number }
  | { type: 'room:remove_bot'; seatIndex: number }
  | { type: 'room:invite_friend'; targetUid: string; seatIndex: number }
  | { type: 'room:set_mic_mode'; micMode: MicMode }
  | { type: 'room:start_game' }
  | { type: 'room:restart_game' }
  | { type: 'room:back_to_lobby' }
  | { type: 'game:play_card'; cardId: string; chosenColor?: CardColor }
  | { type: 'game:draw' }
  | { type: 'game:call_magic' }
  | { type: 'voice:mic_state'; enabled: boolean }
  | { type: 'voice:speaking'; speaking: boolean }
  | {
      type: 'webrtc:signal';
      toUid: string;
      signalType: 'offer' | 'answer' | 'ice';
      payload: unknown;
    };

export type ServerMessage =
  | {
      type: 'auth:welcome';
      profile: PlayerProfile;
      friendProfiles: PublicProfile[];
      rooms: RoomSummary[];
      activeRoom: RoomStateView | null;
    }
  | {
      type: 'profile:sync';
      profile: PlayerProfile;
      friendProfiles: PublicProfile[];
    }
  | { type: 'room:list_update'; rooms: RoomSummary[] }
  | { type: 'room:state'; room: RoomStateView | null }
  | { type: 'room:invite_received'; invite: RoomInvite }
  | { type: 'toast'; level: 'info' | 'success' | 'error'; message: string }
  | {
      type: 'webrtc:signal';
      fromUid: string;
      signalType: 'offer' | 'answer' | 'ice';
      payload: unknown;
    };

import type { PlayerAvatar } from '../shared/types.ts';

interface AvatarBadgeProps {
  avatar: PlayerAvatar | null | undefined;
  displayName: string;
  size?: 'sm' | 'md' | 'lg';
  speaking?: boolean;
}

const INITIALS_BG: Record<string, string> = {
  GOLD: 'bg-gradient-to-br from-[#D4AF37] to-[#8C6414] text-[#141008]',
  BROWN: 'bg-gradient-to-br from-[#8B4A2B] to-[#4E2411] text-[#FAF5EA]',
  PINK: 'bg-gradient-to-br from-[#DB2777] to-[#831843] text-[#FAF5EA]',
  ORANGE: 'bg-gradient-to-br from-[#EA580C] to-[#9A3412] text-[#FAF5EA]',
  BLACK: 'bg-gradient-to-br from-[#334155] to-[#0F172A] text-[#FAF5EA]',
  EMERALD: 'bg-gradient-to-br from-[#10B981] to-[#065F46] text-[#FAF5EA]',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'PL';
}

export function AvatarBadge({ avatar, displayName, size = 'md', speaking = false }: AvatarBadgeProps) {
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-sm'
      : size === 'lg'
        ? 'w-14 h-14 text-2xl'
        : 'w-10 h-10 text-base';

  const ringClass = speaking
    ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-[#0D1E19]'
    : 'border border-[#D4AF37]/30';

  if (avatar?.kind === 'IMAGE' && avatar.value.startsWith('data:image/')) {
    return (
      <div className={`${sizeClass} rounded-full overflow-hidden shrink-0 ${ringClass} bg-[#132620]`}>
        <img
          src={avatar.value}
          alt={displayName}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  if (avatar?.kind === 'INITIALS') {
    const bg = INITIALS_BG[avatar.value] ?? INITIALS_BG.GOLD;
    return (
      <div
        className={`${sizeClass} ${bg} ${ringClass} rounded-full shrink-0 flex items-center justify-center font-bold tracking-tight select-none`}
      >
        {getInitials(displayName)}
      </div>
    );
  }

  const emoji = avatar?.kind === 'EMOJI' ? avatar.value : '🃏';
  return (
    <div
      className={`${sizeClass} ${ringClass} rounded-full shrink-0 bg-[#152B24] flex items-center justify-center select-none`}
    >
      <span aria-hidden="true">{emoji}</span>
    </div>
  );
}

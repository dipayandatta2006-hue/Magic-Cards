import type { Card, CardColor } from '../shared/types.ts';

interface PlayingCardProps {
  card: Card;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  playable?: boolean;
  dimmed?: boolean;
  restrictedReason?: string;
  onClick?: () => void;
  className?: string;
}

const COLOR_STYLES: Record<
  CardColor,
  {
    bg: string;
    medallion: string;
    text: string;
    border: string;
    accent: string;
    label: string;
  }
> = {
  BROWN: {
    bg: 'bg-[#6E3B23]',
    medallion: 'bg-[#542B18]',
    text: 'text-[#6E3B23]',
    border: 'border-[#A66544]/50',
    accent: '#D99B78',
    label: 'Brown',
  },
  PINK: {
    bg: 'bg-[#C9226B]',
    medallion: 'bg-[#9E1652]',
    text: 'text-[#C9226B]',
    border: 'border-[#F472B6]/50',
    accent: '#FBCFE8',
    label: 'Pink',
  },
  ORANGE: {
    bg: 'bg-[#D95314]',
    medallion: 'bg-[#AC3D0A]',
    text: 'text-[#D95314]',
    border: 'border-[#FB923C]/50',
    accent: '#FED7AA',
    label: 'Orange',
  },
  BLACK: {
    bg: 'bg-[#1D232B]',
    medallion: 'bg-[#11151A]',
    text: 'text-[#1D232B]',
    border: 'border-[#64748B]/50',
    accent: '#CBD5E1',
    label: 'Black',
  },
};

export function SuitEmblem({ color, className = 'w-3.5 h-3.5' }: { color: CardColor; className?: string }) {
  switch (color) {
    case 'BROWN':
      // Diamond Oak Leaf / Shield
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2L19 12L12 22L5 12L12 2Z" />
        </svg>
      );
    case 'PINK':
      // Lotus / Heart Petal
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
      );
    case 'ORANGE':
      // Sunburst
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="5.5" />
          <path d="M12 1v3M12 20v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M1 12h3M20 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'BLACK':
      // Classic Spade
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2C9 7 4 10.5 4 14.5C4 17.2 6.2 19 8.8 19C10.2 19 11.2 18.4 11.7 17.6L10.3 22H13.7L12.3 17.6C12.8 18.4 13.8 19 15.2 19C17.8 19 20 17.2 20 14.5C20 10.5 15 7 12 2Z" />
        </svg>
      );
  }
}

function PowerCenterIcon({ card, size }: { card: Card; size: 'xs' | 'sm' | 'md' | 'lg' }) {
  const iconDim =
    size === 'xs'
      ? 'w-5 h-5'
      : size === 'sm'
        ? 'w-6 h-6'
        : size === 'lg'
          ? 'w-12 h-12'
          : 'w-9 h-9';

  switch (card.type) {
    case 'REVERSE':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={iconDim} aria-hidden="true">
          <path
            d="M8 12h13l-4-4M24 20H11l4 4"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.4" />
        </svg>
      );
    case 'BLOCK':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={iconDim} aria-hidden="true">
          <circle cx="16" cy="16" r="10.5" stroke="currentColor" strokeWidth="2.8" />
          <path d="M9 23L23 9" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'DRAW_2':
      return (
        <div className="flex flex-col items-center leading-none">
          <span
            className={`font-display font-bold tracking-tight ${
              size === 'xs' ? 'text-xs' : size === 'sm' ? 'text-base' : size === 'lg' ? 'text-3xl' : 'text-2xl'
            }`}
          >
            +2
          </span>
        </div>
      );
    case 'GOLD_DRAW_4':
    case 'GOLD_DRAW_6':
    case 'GOLD_DRAW_8': {
      const val = card.type === 'GOLD_DRAW_4' ? '+4' : card.type === 'GOLD_DRAW_6' ? '+6' : '+8';
      return (
        <div className="flex flex-col items-center leading-none">
          <span
            className={`font-display font-bold tracking-tight text-[#F7E08B] drop-shadow-[0_2px_6px_rgba(212,175,55,0.45)] ${
              size === 'xs' ? 'text-sm' : size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-4xl' : 'text-2xl'
            }`}
          >
            {val}
          </span>
          {size !== 'xs' && (
            <span className="mt-1 text-[9px] font-semibold tracking-widest uppercase text-[#D4AF37]">
              Gold
            </span>
          )}
        </div>
      );
    }
    case 'GOLD_DRAW_WILD':
      return (
        <div className="flex flex-col items-center leading-none gap-0.5">
          <span
            className={`font-display font-bold text-[#F7E08B] ${
              size === 'xs' ? 'text-xs' : size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-2xl' : 'text-xl'
            }`}
          >
            +2
          </span>
          <div className="grid grid-cols-2 w-4 h-4 rounded-full overflow-hidden border border-[#F7E08B]/70">
            <span className="bg-[#6E3B23]" />
            <span className="bg-[#C9226B]" />
            <span className="bg-[#D95314]" />
            <span className="bg-[#1D232B]" />
          </div>
        </div>
      );
    case 'GOLD_SHUFFLE':
      return (
        <div className="flex flex-col items-center leading-none gap-1">
          <svg viewBox="0 0 32 32" fill="none" className={`${iconDim} text-[#F7E08B]`} aria-hidden="true">
            <path
              d="M5 10h6l4 6 4-6h8M23 7l4 3-4 3M5 22h6l4-6 4 6h8M23 19l4 3-4 3"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {size !== 'xs' && (
            <span className="text-[9px] font-semibold tracking-wider uppercase text-[#F7E08B]">
              Shuffle
            </span>
          )}
        </div>
      );
    case 'WILD':
      return (
        <div className="flex flex-col items-center gap-1">
          <div
            className={`grid grid-cols-2 rounded-full overflow-hidden border-2 border-[#FAF5EA]/85 rotate-45 shadow-inner ${
              size === 'xs'
                ? 'w-5 h-5'
                : size === 'sm'
                  ? 'w-7 h-7'
                  : size === 'lg'
                    ? 'w-14 h-14'
                    : 'w-10 h-10'
            }`}
          >
            <span className="bg-[#6E3B23]" />
            <span className="bg-[#C9226B]" />
            <span className="bg-[#1D232B]" />
            <span className="bg-[#D95314]" />
          </div>
        </div>
      );
    default:
      return null;
  }
}

function getCornerLabel(card: Card): string {
  switch (card.type) {
    case 'NUMBER':
      return String(card.number ?? '');
    case 'REVERSE':
      return 'REV';
    case 'BLOCK':
      return 'BLK';
    case 'DRAW_2':
      return '+2';
    case 'GOLD_DRAW_4':
      return '+4';
    case 'GOLD_DRAW_6':
      return '+6';
    case 'GOLD_DRAW_8':
      return '+8';
    case 'GOLD_DRAW_WILD':
      return '+2W';
    case 'GOLD_SHUFFLE':
      return 'SHF';
    case 'WILD':
      return 'WLD';
  }
}

export function PlayingCard({
  card,
  size = 'md',
  playable = false,
  dimmed = false,
  restrictedReason,
  onClick,
  className = '',
}: PlayingCardProps) {
  const sizeStyles =
    size === 'xs'
      ? 'w-11 h-16 rounded-md p-[2px]'
      : size === 'sm'
        ? 'w-16 h-24 rounded-lg p-[3px]'
        : size === 'lg'
          ? 'w-28 h-40 sm:w-32 sm:h-46 rounded-xl p-[5px]'
          : 'w-20 h-29 sm:w-24 sm:h-34 rounded-xl p-[4px]';

  const isGold = card.suiteColor === 'GOLD';
  const isWild = card.suiteColor === 'WILD';
  const colorStyle = card.color ? COLOR_STYLES[card.color] : null;
  const cornerLabel = getCornerLabel(card);
  const needsUnderline = card.type === 'NUMBER' && (card.number === 6 || card.number === 9);

  const outerFrame = isGold
    ? 'bg-gradient-to-br from-[#F7E08B] via-[#C8962E] to-[#7D5710] shadow-[0_8px_20px_rgba(0,0,0,0.45)]'
    : isWild
      ? 'bg-gradient-to-br from-[#E2D5BE] via-[#9C8868] to-[#4A3F2E] shadow-[0_8px_20px_rgba(0,0,0,0.45)]'
      : 'bg-[#FAF5EA] shadow-[0_6px_16px_rgba(0,0,0,0.4)]';

  const innerSurface = isGold
    ? 'bg-gradient-to-b from-[#1E1A12] via-[#13100B] to-[#1D1810] border border-[#F7E08B]/35 text-[#F7E08B]'
    : isWild
      ? 'bg-gradient-to-b from-[#1B222A] to-[#0E1318] border border-white/15 text-[#FAF5EA]'
      : `${colorStyle?.bg ?? 'bg-slate-800'} border ${colorStyle?.border ?? ''} text-[#FAF5EA]`;

  const interactiveClasses = onClick
    ? playable
      ? 'cursor-pointer hover:-translate-y-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7E08B] ring-2 ring-[#F7E08B]/75 transition-transform duration-150'
      : dimmed
        ? 'cursor-not-allowed opacity-45 saturate-75 transition-opacity duration-150'
        : 'cursor-pointer hover:-translate-y-1 transition-transform duration-150'
    : '';

  const cornerTextSize =
    size === 'xs'
      ? 'text-[9px]'
      : size === 'sm'
        ? 'text-[11px]'
        : size === 'lg'
          ? 'text-sm'
          : 'text-xs';

  const centerNumberSize =
    size === 'xs'
      ? 'text-base'
      : size === 'sm'
        ? 'text-xl'
        : size === 'lg'
          ? 'text-5xl'
          : 'text-3xl';

  const innerRadius = size === 'xs' ? 'rounded-[4px]' : size === 'sm' ? 'rounded-[5px]' : 'rounded-[8px]';

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      disabled={onClick ? dimmed && !playable : undefined}
      title={restrictedReason ?? `${colorStyle?.label ?? card.suiteColor} ${cornerLabel}`}
      className={`relative select-none shrink-0 text-left ${sizeStyles} ${outerFrame} ${interactiveClasses} ${className}`}
    >
      <div className={`w-full h-full ${innerRadius} ${innerSurface} relative flex flex-col justify-between p-1.5 overflow-hidden`}>
        {/* Subtle decorative inner ring */}
        <div
          className={`pointer-events-none absolute inset-1 border ${
            isGold ? 'border-[#F7E08B]/20' : 'border-white/12'
          } rounded-[5px]`}
        />

        {/* Top-Left Corner Index */}
        <div className={`relative z-10 flex items-center gap-0.5 font-display font-bold leading-none tabular-nums ${cornerTextSize}`}>
          <span className={needsUnderline ? 'underline decoration-1 underline-offset-2' : ''}>
            {cornerLabel}
          </span>
          {card.color && size !== 'xs' && (
            <SuitEmblem color={card.color} className={size === 'lg' ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5'} />
          )}
        </div>

        {/* Centerpiece Medallion */}
        <div className="relative z-10 flex items-center justify-center my-auto">
          <div
            className={`flex items-center justify-center rounded-full border ${
              isGold
                ? 'bg-[#292113]/90 border-[#F7E08B]/35'
                : isWild
                  ? 'bg-[#121820]/90 border-white/15'
                  : `${colorStyle?.medallion ?? 'bg-black/20'} border-white/15`
            } ${
              size === 'xs'
                ? 'w-7 h-7'
                : size === 'sm'
                  ? 'w-10 h-10'
                  : size === 'lg'
                    ? 'w-20 h-20'
                    : 'w-14 h-14'
            }`}
          >
            {card.type === 'NUMBER' ? (
              <span
                className={`font-display font-bold leading-none tabular-nums ${centerNumberSize} ${
                  needsUnderline ? 'underline decoration-2 underline-offset-4' : ''
                }`}
              >
                {card.number}
              </span>
            ) : (
              <PowerCenterIcon card={card} size={size} />
            )}
          </div>
        </div>

        {/* Bottom-Right Corner Index (rotated) */}
        <div
          className={`relative z-10 flex items-center justify-end gap-0.5 font-display font-bold leading-none tabular-nums rotate-180 ${cornerTextSize}`}
        >
          <span className={needsUnderline ? 'underline decoration-1 underline-offset-2' : ''}>
            {cornerLabel}
          </span>
          {card.color && size !== 'xs' && (
            <SuitEmblem color={card.color} className={size === 'lg' ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5'} />
          )}
        </div>
      </div>
    </Tag>
  );
}

export function CardBack({
  size = 'md',
  onClick,
  label,
  className = '',
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  onClick?: () => void;
  label?: string;
  className?: string;
}) {
  const sizeStyles =
    size === 'xs'
      ? 'w-7 h-10 rounded'
      : size === 'sm'
        ? 'w-14 h-20 rounded-lg'
        : size === 'lg'
          ? 'w-28 h-40 sm:w-32 sm:h-46 rounded-xl'
          : 'w-20 h-29 rounded-xl';

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={label ?? 'Card Back'}
      className={`relative overflow-hidden border border-[#D4AF37]/50 bg-[#14171C] shadow-[0_8px_20px_rgba(0,0,0,0.45)] shrink-0 ${sizeStyles} ${
        onClick
          ? 'cursor-pointer hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7E08B] transition-transform duration-150'
          : ''
      } ${className}`}
    >
      <img
        src="/src/assets/images/magic_card_back_1795813629124.jpg"
        alt="Dipayan Magic Cards deck back"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
      {label && (
        <span className="absolute inset-x-1 bottom-1.5 rounded bg-black/75 px-1.5 py-0.5 text-center text-[10px] font-semibold tracking-wide text-[#F7E08B] backdrop-blur-sm">
          {label}
        </span>
      )}
    </Tag>
  );
}

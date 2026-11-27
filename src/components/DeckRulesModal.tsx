import { useMemo } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { generateOfficial202Deck, validateDeck202 } from '../shared/deck.ts';
import type { Card } from '../shared/types.ts';
import { PlayingCard } from './PlayingCard.tsx';

interface DeckRulesModalProps {
  open: boolean;
  onClose: () => void;
}

const SAMPLE_CARDS: Card[] = [
  { id: 'sample-1', type: 'NUMBER', suiteColor: 'BROWN', color: 'BROWN', number: 15 },
  { id: 'sample-2', type: 'REVERSE', suiteColor: 'PINK', color: 'PINK', number: null },
  { id: 'sample-3', type: 'BLOCK', suiteColor: 'ORANGE', color: 'ORANGE', number: null },
  { id: 'sample-4', type: 'DRAW_2', suiteColor: 'BLACK', color: 'BLACK', number: null },
  { id: 'sample-5', type: 'GOLD_DRAW_4', suiteColor: 'GOLD', color: null, number: null },
  { id: 'sample-6', type: 'GOLD_DRAW_6', suiteColor: 'GOLD', color: null, number: null },
  { id: 'sample-7', type: 'GOLD_DRAW_8', suiteColor: 'GOLD', color: null, number: null },
  { id: 'sample-8', type: 'GOLD_DRAW_WILD', suiteColor: 'GOLD', color: null, number: null },
  { id: 'sample-9', type: 'GOLD_SHUFFLE', suiteColor: 'GOLD', color: null, number: null },
  { id: 'sample-10', type: 'WILD', suiteColor: 'WILD', color: null, number: null },
];

export function DeckRulesModal({ open, onClose }: DeckRulesModalProps) {
  const report = useMemo(() => validateDeck202(generateOfficial202Deck()), []);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-4xl rounded-xl border border-[#D4AF37]/25 bg-[#0F1E19] text-[#F4EFE6] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold">Official 202-Card Deck & Rules</h2>
            <p className="text-xs text-[#A8B5AF] mt-0.5">
              Dipayan Magic Cards · Verified 202-Card Composition & Escalation Rules
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="rounded-lg p-2 text-[#A8B5AF] hover:bg-white/5 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[78vh] overflow-y-auto space-y-6">
          {/* Card Gallery */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37] mb-3">
              Official Card Design Lineup
            </h3>
            <div className="flex gap-2.5 overflow-x-auto pb-2">
              {SAMPLE_CARDS.map((card) => (
                <PlayingCard key={card.id} card={card} size="sm" />
              ))}
            </div>
          </div>

          {/* Live 202-Card Validator Report */}
          <div className="rounded-lg border border-white/10 bg-[#0A1411] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Deck Validator: {report.valid ? 'Verified Exact 202 Cards' : 'Validation Error'}
              </div>
              <span className="font-mono-tabular text-xs text-[#D6DDD9]">
                {report.numberCardsTotal} Number + {report.coloredPowerTotal} Power + {report.goldAndWildTotal} Gold/Wild = {report.totalCards} Total
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {(['BROWN', 'PINK', 'ORANGE', 'BLACK'] as const).map((c) => {
                const row = report.breakdown.byColor[c];
                return (
                  <div key={c} className="rounded-md border border-white/10 bg-[#0F1E19] p-3">
                    <p className="font-semibold text-white mb-1">{c}</p>
                    <p className="text-[#A8B5AF] tabular-nums">1–15 (×2): {row.numbers}</p>
                    <p className="text-[#A8B5AF] tabular-nums">Reverse: {row.reverse} · Block: {row.block} · +2: {row.draw2}</p>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs text-center">
              <div className="rounded-md border border-[#D4AF37]/20 bg-[#0F1E19] p-2">
                <p className="text-[#F7E08B] font-semibold">Gold +4</p>
                <p className="font-mono-tabular text-white">{report.breakdown.goldDraw4}</p>
              </div>
              <div className="rounded-md border border-[#D4AF37]/20 bg-[#0F1E19] p-2">
                <p className="text-[#F7E08B] font-semibold">Gold +6</p>
                <p className="font-mono-tabular text-white">{report.breakdown.goldDraw6}</p>
              </div>
              <div className="rounded-md border border-[#D4AF37]/20 bg-[#0F1E19] p-2">
                <p className="text-[#F7E08B] font-semibold">Gold +8</p>
                <p className="font-mono-tabular text-white">{report.breakdown.goldDraw8}</p>
              </div>
              <div className="rounded-md border border-[#D4AF37]/20 bg-[#0F1E19] p-2">
                <p className="text-[#F7E08B] font-semibold">Gold +2 Wild</p>
                <p className="font-mono-tabular text-white">{report.breakdown.goldDrawWild}</p>
              </div>
              <div className="rounded-md border border-[#D4AF37]/20 bg-[#0F1E19] p-2">
                <p className="text-[#F7E08B] font-semibold">Gold Shuffle</p>
                <p className="font-mono-tabular text-white">{report.breakdown.goldShuffle}</p>
              </div>
              <div className="rounded-md border border-white/15 bg-[#0F1E19] p-2">
                <p className="text-white font-semibold">Standard Wild</p>
                <p className="font-mono-tabular text-white">{report.breakdown.standardWild}</p>
              </div>
            </div>
          </div>

          {/* Key Rules */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-[#D6DDD9]">
            <div className="rounded-lg border border-white/10 bg-[#0A1411] p-4 space-y-2">
              <h4 className="font-semibold text-[#F7E08B]">Core Match Flow & Modes</h4>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[#B6C2BC]">
                <li>10 cards dealt to every player. Initial Top Card flips until a Number Card (1–15) appears.</li>
                <li>Match by Active Color, Number (1–15), Action/Power Type, or play any Gold/Wild card.</li>
                <li>No valid move? Draw 1 card from the draw pile and pass turn to the next seat.</li>
                <li>Team Mode (4–10 players, 2–5 teams): Teammates view each other&apos;s hands and share Private Team Mic. First teammate to reach 0 cards wins for the entire team.</li>
              </ul>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#0A1411] p-4 space-y-2">
              <h4 className="font-semibold text-[#F7E08B]">Draw Stacking & 2-Card MAGIC Rule</h4>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[#B6C2BC]">
                <li>Draw Stacking: On +2 stack +2 or +4. On +4 stack +4 or +6. On +6 stack +6 or +8. +8 is the maximum stack limit.</li>
                <li>Reverse in 2-player matches immediately grants the caster an extra turn.</li>
                <li>Gold Shuffle collects all held cards across every player, shuffles them, and deals them back evenly.</li>
                <li>2-Card Power Restriction: At 2 or fewer cards, only Number Cards (1–15) can be played. Press the MAGIC button at 2 cards before the next player acts or draw +2 penalty cards.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

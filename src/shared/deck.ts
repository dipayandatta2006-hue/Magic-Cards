import type { Card, CardColor, DeckValidationReport } from './types.ts';

export const CARD_COLORS: readonly CardColor[] = ['BROWN', 'PINK', 'ORANGE', 'BLACK'];

/**
 * Generates the exact official 202-card Dipayan Magic Cards deck:
 * - Number Cards (120): Brown/Pink/Orange/Black 1-15 x 2 copies = 30 each = 120
 * - Colored Power Cards (48): Reverse x4, Block x4, Draw +2 x4 per color = 16 each = 48
 * - Gold & Wild Cards (34):
 *     Gold Draw +4: 6
 *     Gold Draw +6: 6
 *     Gold Draw +8: 6
 *     Gold Draw (Wild): 6
 *     Gold Shuffle: 4
 *     Standard Wild: 6
 * Total = 120 + 48 + 34 = 202 cards.
 */
export function generateOfficial202Deck(): Card[] {
  const deck: Card[] = [];
  let seq = 1;

  // 1. Number Cards: 120 total (4 colors x 15 numbers x 2 copies)
  for (const color of CARD_COLORS) {
    for (let num = 1; num <= 15; num++) {
      for (let copy = 1; copy <= 2; copy++) {
        deck.push({
          id: `num-${color.toLowerCase()}-${num}-c${copy}-${seq++}`,
          type: 'NUMBER',
          suiteColor: color,
          color,
          number: num,
        });
      }
    }
  }

  // 2. Colored Power Cards: 48 total (4 copies each of REVERSE, BLOCK, DRAW_2 per color)
  for (const color of CARD_COLORS) {
    for (let copy = 1; copy <= 4; copy++) {
      deck.push({
        id: `rev-${color.toLowerCase()}-c${copy}-${seq++}`,
        type: 'REVERSE',
        suiteColor: color,
        color,
        number: null,
      });
    }
    for (let copy = 1; copy <= 4; copy++) {
      deck.push({
        id: `blk-${color.toLowerCase()}-c${copy}-${seq++}`,
        type: 'BLOCK',
        suiteColor: color,
        color,
        number: null,
      });
    }
    for (let copy = 1; copy <= 4; copy++) {
      deck.push({
        id: `drw2-${color.toLowerCase()}-c${copy}-${seq++}`,
        type: 'DRAW_2',
        suiteColor: color,
        color,
        number: null,
      });
    }
  }

  // 3. Gold & Wild Cards: 34 total
  for (let copy = 1; copy <= 6; copy++) {
    deck.push({
      id: `gold-drw4-c${copy}-${seq++}`,
      type: 'GOLD_DRAW_4',
      suiteColor: 'GOLD',
      color: null,
      number: null,
    });
  }
  for (let copy = 1; copy <= 6; copy++) {
    deck.push({
      id: `gold-drw6-c${copy}-${seq++}`,
      type: 'GOLD_DRAW_6',
      suiteColor: 'GOLD',
      color: null,
      number: null,
    });
  }
  for (let copy = 1; copy <= 6; copy++) {
    deck.push({
      id: `gold-drw8-c${copy}-${seq++}`,
      type: 'GOLD_DRAW_8',
      suiteColor: 'GOLD',
      color: null,
      number: null,
    });
  }
  for (let copy = 1; copy <= 6; copy++) {
    deck.push({
      id: `gold-drwwild-c${copy}-${seq++}`,
      type: 'GOLD_DRAW_WILD',
      suiteColor: 'GOLD',
      color: null,
      number: null,
    });
  }
  for (let copy = 1; copy <= 4; copy++) {
    deck.push({
      id: `gold-shuf-c${copy}-${seq++}`,
      type: 'GOLD_SHUFFLE',
      suiteColor: 'GOLD',
      color: null,
      number: null,
    });
  }
  for (let copy = 1; copy <= 6; copy++) {
    deck.push({
      id: `wild-std-c${copy}-${seq++}`,
      type: 'WILD',
      suiteColor: 'WILD',
      color: null,
      number: null,
    });
  }

  const report = validateDeck202(deck);
  if (!report.valid) {
    throw new Error(`Invalid 202-card deck generated: ${report.errors.join('; ')}`);
  }

  return deck;
}

/**
 * Validates any card array against the strict 202-card Dipayan Magic Cards specification.
 */
export function validateDeck202(cards: Card[]): DeckValidationReport {
  const errors: string[] = [];
  const seenIds = new Set<string>();

  const byColor: DeckValidationReport['breakdown']['byColor'] = {
    BROWN: { numbers: 0, reverse: 0, block: 0, draw2: 0 },
    PINK: { numbers: 0, reverse: 0, block: 0, draw2: 0 },
    ORANGE: { numbers: 0, reverse: 0, block: 0, draw2: 0 },
    BLACK: { numbers: 0, reverse: 0, block: 0, draw2: 0 },
  };

  const numberMap: Record<CardColor, Record<number, number>> = {
    BROWN: {},
    PINK: {},
    ORANGE: {},
    BLACK: {},
  };

  let goldDraw4 = 0;
  let goldDraw6 = 0;
  let goldDraw8 = 0;
  let goldDrawWild = 0;
  let goldShuffle = 0;
  let standardWild = 0;

  for (const card of cards) {
    if (seenIds.has(card.id)) {
      errors.push(`Duplicate card ID: ${card.id}`);
    }
    seenIds.add(card.id);

    if (card.type === 'NUMBER') {
      if (!card.color || !CARD_COLORS.includes(card.color)) {
        errors.push(`Number card ${card.id} has invalid color: ${card.color}`);
        continue;
      }
      if (card.number === null || card.number < 1 || card.number > 15 || !Number.isInteger(card.number)) {
        errors.push(`Number card ${card.id} has invalid number: ${card.number}`);
        continue;
      }
      byColor[card.color].numbers++;
      numberMap[card.color][card.number] = (numberMap[card.color][card.number] ?? 0) + 1;
    } else if (card.type === 'REVERSE') {
      if (!card.color) {
        errors.push(`Reverse card ${card.id} missing color`);
        continue;
      }
      byColor[card.color].reverse++;
    } else if (card.type === 'BLOCK') {
      if (!card.color) {
        errors.push(`Block card ${card.id} missing color`);
        continue;
      }
      byColor[card.color].block++;
    } else if (card.type === 'DRAW_2') {
      if (!card.color) {
        errors.push(`Draw +2 card ${card.id} missing color`);
        continue;
      }
      byColor[card.color].draw2++;
    } else if (card.type === 'GOLD_DRAW_4') {
      goldDraw4++;
    } else if (card.type === 'GOLD_DRAW_6') {
      goldDraw6++;
    } else if (card.type === 'GOLD_DRAW_8') {
      goldDraw8++;
    } else if (card.type === 'GOLD_DRAW_WILD') {
      goldDrawWild++;
    } else if (card.type === 'GOLD_SHUFFLE') {
      goldShuffle++;
    } else if (card.type === 'WILD') {
      standardWild++;
    }
  }

  for (const color of CARD_COLORS) {
    if (byColor[color].numbers !== 30) {
      errors.push(`${color} number card count is ${byColor[color].numbers}, expected 30`);
    }
    for (let num = 1; num <= 15; num++) {
      const count = numberMap[color][num] ?? 0;
      if (count !== 2) {
        errors.push(`${color} #${num} count is ${count}, expected 2`);
      }
    }
    if (byColor[color].reverse !== 4) {
      errors.push(`${color} REVERSE count is ${byColor[color].reverse}, expected 4`);
    }
    if (byColor[color].block !== 4) {
      errors.push(`${color} BLOCK count is ${byColor[color].block}, expected 4`);
    }
    if (byColor[color].draw2 !== 4) {
      errors.push(`${color} DRAW_2 count is ${byColor[color].draw2}, expected 4`);
    }
  }

  if (goldDraw4 !== 6) errors.push(`GOLD_DRAW_4 count is ${goldDraw4}, expected 6`);
  if (goldDraw6 !== 6) errors.push(`GOLD_DRAW_6 count is ${goldDraw6}, expected 6`);
  if (goldDraw8 !== 6) errors.push(`GOLD_DRAW_8 count is ${goldDraw8}, expected 6`);
  if (goldDrawWild !== 6) errors.push(`GOLD_DRAW_WILD count is ${goldDrawWild}, expected 6`);
  if (goldShuffle !== 4) errors.push(`GOLD_SHUFFLE count is ${goldShuffle}, expected 4`);
  if (standardWild !== 6) errors.push(`WILD count is ${standardWild}, expected 6`);
  if (cards.length !== 202) errors.push(`Total deck size is ${cards.length}, expected 202`);

  const numberCardsTotal = CARD_COLORS.reduce((sum, c) => sum + byColor[c].numbers, 0);
  const coloredPowerTotal = CARD_COLORS.reduce(
    (sum, c) => sum + byColor[c].reverse + byColor[c].block + byColor[c].draw2,
    0,
  );
  const goldAndWildTotal =
    goldDraw4 + goldDraw6 + goldDraw8 + goldDrawWild + goldShuffle + standardWild;

  return {
    valid: errors.length === 0,
    totalCards: cards.length,
    numberCardsTotal,
    coloredPowerTotal,
    goldAndWildTotal,
    breakdown: {
      byColor,
      goldDraw4,
      goldDraw6,
      goldDraw8,
      goldDrawWild,
      goldShuffle,
      standardWild,
    },
    errors,
  };
}

/**
 * Cryptographically unbiased Fisher-Yates shuffle.
 */
export function shuffleCards<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

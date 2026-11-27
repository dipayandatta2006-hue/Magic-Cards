import { generateOfficial202Deck, shuffleCards } from './deck.ts';
import type {
  Card,
  CardColor,
  CardType,
  GameLogEntry,
  GameMode,
  GamePlayerState,
  PlayerAvatar,
  ServerGameState,
  StackTier,
} from './types.ts';

export interface SeatParticipantInput {
  uid: string;
  seatIndex: number;
  teamId: number | null;
  displayName: string;
  avatar: PlayerAvatar;
  isBot: boolean;
  connected: boolean;
}

export function isPowerOrWildCard(card: Card): boolean {
  return card.type !== 'NUMBER';
}

export function cardRequiresColorChoice(card: Card): boolean {
  return (
    card.type === 'GOLD_DRAW_4' ||
    card.type === 'GOLD_DRAW_6' ||
    card.type === 'GOLD_DRAW_8' ||
    card.type === 'GOLD_DRAW_WILD' ||
    card.type === 'WILD'
  );
}

export function getDrawAmountForType(type: CardType): number {
  switch (type) {
    case 'DRAW_2':
    case 'GOLD_DRAW_WILD':
      return 2;
    case 'GOLD_DRAW_4':
      return 4;
    case 'GOLD_DRAW_6':
      return 6;
    case 'GOLD_DRAW_8':
      return 8;
    default:
      return 0;
  }
}

export function getStackTierForType(type: CardType): StackTier {
  switch (type) {
    case 'DRAW_2':
    case 'GOLD_DRAW_WILD':
      return 2;
    case 'GOLD_DRAW_4':
      return 4;
    case 'GOLD_DRAW_6':
      return 6;
    case 'GOLD_DRAW_8':
      return 8;
    default:
      return null;
  }
}

/**
 * Checks whether a card can be legally played by a player given the current game state.
 */
export function isCardPlayable(
  card: Card,
  playerHandSize: number,
  topCard: Card,
  activeColor: CardColor,
  drawStack: number,
  stackTier: StackTier,
): { valid: boolean; reason?: string } {
  // Rule 3: 2-Card Power Restriction
  // Once a player has 2 cards or fewer, they are restricted from playing Power, Action, Gold, or Wild cards—
  // only Number Cards (1-15) may be played to finish the game.
  if (playerHandSize <= 2 && isPowerOrWildCard(card)) {
    return {
      valid: false,
      reason: '2-Card Rule: Only Number Cards (1–15) may be played with 2 or fewer cards.',
    };
  }

  // Rule 2: Draw Stacking & Escalation
  if (drawStack > 0 && stackTier !== null) {
    if (stackTier === 8) {
      return {
        valid: false,
        reason: 'Maximum stack (+8) reached. No further cards can be stacked.',
      };
    }

    const cardTier = getStackTierForType(card.type);
    if (cardTier === null) {
      return {
        valid: false,
        reason: `Must stack a valid draw card on +${stackTier} or draw ${drawStack} cards.`,
      };
    }

    // Escalation matrix:
    // On +2 -> +2 or +4
    // On +4 -> +4 or +6
    // On +6 -> +6 or +8
    // On +8 -> nothing
    if (stackTier === 2 && (cardTier === 2 || cardTier === 4)) {
      return { valid: true };
    }
    if (stackTier === 4 && (cardTier === 4 || cardTier === 6)) {
      return { valid: true };
    }
    if (stackTier === 6 && (cardTier === 6 || cardTier === 8)) {
      return { valid: true };
    }

    return {
      valid: false,
      reason: `Cannot stack +${cardTier} on +${stackTier}.`,
    };
  }

  // Normal Turn Validity (drawStack === 0):
  // 1. Gold or Wild Card
  if (card.suiteColor === 'GOLD' || card.suiteColor === 'WILD') {
    return { valid: true };
  }

  // 2. Color Match
  if (card.color !== null && card.color === activeColor) {
    return { valid: true };
  }

  // 3. Number Match (both Number Cards 1-15 with exact same number)
  if (
    card.type === 'NUMBER' &&
    topCard.type === 'NUMBER' &&
    card.number !== null &&
    card.number === topCard.number
  ) {
    return { valid: true };
  }

  // 4. Action / Power Type Match (same non-number action/power type)
  if (card.type !== 'NUMBER' && card.type === topCard.type) {
    return { valid: true };
  }

  return {
    valid: false,
    reason: 'Card does not match active color, number, or power type.',
  };
}

function makeLog(
  text: string,
  kind: GameLogEntry['kind'],
  actorUid?: string,
): GameLogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    text,
    kind,
    actorUid,
  };
}

function appendLog(state: ServerGameState, entry: GameLogEntry): void {
  state.logs.push(entry);
  if (state.logs.length > 60) {
    state.logs.splice(0, state.logs.length - 60);
  }
}

/**
 * Reshuffles all cards beneath the current Top Card when the draw pile runs out.
 */
function ensureDrawPileAvailable(state: ServerGameState): void {
  if (state.drawPile.length > 0) return;
  if (state.discardPile.length <= 1) return;

  const top = state.discardPile[state.discardPile.length - 1];
  const underCards = state.discardPile.slice(0, state.discardPile.length - 1);
  state.drawPile = shuffleCards(underCards);
  state.discardPile = [top];
  state.topCard = top;

  appendLog(
    state,
    makeLog(`Deck reshuffled (${state.drawPile.length} cards returned to draw pile).`, 'SYSTEM'),
  );
}

function drawCardsFromPile(state: ServerGameState, count: number): Card[] {
  const drawn: Card[] = [];
  for (let i = 0; i < count; i++) {
    ensureDrawPileAvailable(state);
    const card = state.drawPile.pop();
    if (!card) break;
    drawn.push(card);
  }
  return drawn;
}

function advanceSeatIndex(
  currentIndex: number,
  totalPlayers: number,
  direction: 1 | -1,
  steps = 1,
): number {
  const raw = (currentIndex + direction * steps) % totalPlayers;
  return raw < 0 ? raw + totalPlayers : raw;
}

export function formatCardName(card: Card): string {
  switch (card.type) {
    case 'NUMBER':
      return `${card.color} ${card.number}`;
    case 'REVERSE':
      return `${card.color} REVERSE`;
    case 'BLOCK':
      return `${card.color} BLOCK`;
    case 'DRAW_2':
      return `${card.color} +2`;
    case 'GOLD_DRAW_4':
      return 'GOLD +4';
    case 'GOLD_DRAW_6':
      return 'GOLD +6';
    case 'GOLD_DRAW_8':
      return 'GOLD +8';
    case 'GOLD_DRAW_WILD':
      return 'GOLD DRAW WILD (+2)';
    case 'GOLD_SHUFFLE':
      return 'GOLD SHUFFLE';
    case 'WILD':
      return 'STANDARD WILD';
  }
}

/**
 * Creates the initial match state:
 * - Generates & validates 202-card deck, shuffles
 * - Deals 10 cards to each player
 * - Flips cards until a Number Card (1-15) becomes the starting Top Card
 * - Starts at Seat 1 (index 0) moving clockwise (1)
 */
export function createInitialGameState(
  roomId: string,
  mode: GameMode,
  teamCount: number,
  participants: SeatParticipantInput[],
): ServerGameState {
  const sorted = [...participants].sort((a, b) => a.seatIndex - b.seatIndex);
  if (mode === 'SOLO' && (sorted.length < 2 || sorted.length > 10)) {
    throw new Error('Solo Mode requires 2 to 10 players.');
  }
  if (mode === 'TEAM' && (sorted.length < 4 || sorted.length > 10)) {
    throw new Error('Team Mode requires 4 to 10 players.');
  }

  const deck = shuffleCards(generateOfficial202Deck());
  const players: GamePlayerState[] = sorted.map((p) => ({
    uid: p.uid,
    seatIndex: p.seatIndex,
    teamId: p.teamId,
    displayName: p.displayName,
    avatar: p.avatar,
    isBot: p.isBot,
    connected: p.connected,
    hand: [],
    magicPending: false,
    calledMagic: false,
  }));

  // Deal 10 cards per player round-robin
  for (let round = 0; round < 10; round++) {
    for (const player of players) {
      const card = deck.pop();
      if (card) player.hand.push(card);
    }
  }

  // Flip cards until a Number Card (1-15) appears as starting Top Card
  const discardPile: Card[] = [];
  let topCard: Card | undefined;
  while (deck.length > 0) {
    const flipped = deck.pop()!;
    discardPile.push(flipped);
    if (flipped.type === 'NUMBER' && flipped.color !== null) {
      topCard = flipped;
      break;
    }
  }

  if (!topCard || !topCard.color) {
    throw new Error('Failed to find starting Number Card in deck.');
  }

  const skippedCount = discardPile.length - 1;
  const logs: GameLogEntry[] = [
    makeLog(
      `Match started (${mode === 'TEAM' ? `Team Mode · ${teamCount} Teams` : 'Solo Mode'}) with ${players.length} players. Each dealt 10 cards.`,
      'SYSTEM',
    ),
    makeLog(
      skippedCount > 0
        ? `Flipped ${skippedCount} power card(s) beneath starting top card: ${formatCardName(topCard)}.`
        : `Starting top card: ${formatCardName(topCard)}.`,
      'SYSTEM',
    ),
  ];

  return {
    roomId,
    mode,
    teamCount,
    drawPile: deck,
    discardPile,
    topCard,
    activeColor: topCard.color,
    direction: 1,
    currentTurnSeat: 0,
    drawStack: 0,
    stackTier: null,
    players,
    magicPenaltyCandidateUid: null,
    winnerUid: null,
    winnerTeamId: null,
    turnNumber: 1,
    logs,
  };
}

/**
 * Checks if the previous player forgot to press MAGIC before the next player acted.
 * Applies a 2-card draw penalty immediately if so.
 */
function resolveUnclaimedMagicPenalty(state: ServerGameState): void {
  if (!state.magicPenaltyCandidateUid) return;

  const candidate = state.players.find((p) => p.uid === state.magicPenaltyCandidateUid);
  state.magicPenaltyCandidateUid = null;

  if (candidate && candidate.magicPending && !candidate.calledMagic && candidate.hand.length <= 2 && candidate.hand.length > 0) {
    const penalty = drawCardsFromPile(state, 2);
    candidate.hand.push(...penalty);
    candidate.magicPending = false;
    candidate.calledMagic = false;
    appendLog(
      state,
      makeLog(
        `${candidate.displayName} failed to call MAGIC in time! Drew +2 penalty cards.`,
        'PENALTY',
        candidate.uid,
      ),
    );
  }
}

export function callMagicAction(
  state: ServerGameState,
  playerUid: string,
): { ok: boolean; error?: string } {
  if (state.winnerUid) {
    return { ok: false, error: 'Match is already finished.' };
  }
  const player = state.players.find((p) => p.uid === playerUid);
  if (!player) {
    return { ok: false, error: 'Player not found.' };
  }
  if (player.hand.length > 2) {
    return { ok: false, error: 'MAGIC can only be called when holding 2 cards or fewer.' };
  }
  if (player.calledMagic && !player.magicPending) {
    return { ok: false, error: 'MAGIC already called.' };
  }

  player.calledMagic = true;
  player.magicPending = false;
  if (state.magicPenaltyCandidateUid === player.uid) {
    state.magicPenaltyCandidateUid = null;
  }

  appendLog(
    state,
    makeLog(`${player.displayName} called MAGIC! (2-Card Power Restriction active)`, 'MAGIC', player.uid),
  );

  return { ok: true };
}

export function playCardAction(
  state: ServerGameState,
  playerUid: string,
  cardId: string,
  chosenColor?: CardColor,
): { ok: boolean; error?: string } {
  if (state.winnerUid) {
    return { ok: false, error: 'Match has already ended.' };
  }

  const currentPlayer = state.players[state.currentTurnSeat];
  if (!currentPlayer || currentPlayer.uid !== playerUid) {
    return { ok: false, error: 'It is not your turn.' };
  }

  const cardIdx = currentPlayer.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    return { ok: false, error: 'Card not found in your hand.' };
  }

  const card = currentPlayer.hand[cardIdx];
  const validity = isCardPlayable(
    card,
    currentPlayer.hand.length,
    state.topCard,
    state.activeColor,
    state.drawStack,
    state.stackTier,
  );
  if (!validity.valid) {
    return { ok: false, error: validity.reason ?? 'Invalid card play.' };
  }

  if (cardRequiresColorChoice(card)) {
    if (!chosenColor || !['BROWN', 'PINK', 'ORANGE', 'BLACK'].includes(chosenColor)) {
      return { ok: false, error: 'You must choose an active color (Brown, Pink, Orange, or Black).' };
    }
  }

  // Next player is taking an action: check if previous player missed calling MAGIC
  resolveUnclaimedMagicPenalty(state);

  // Remove card from hand and place on discard pile
  currentPlayer.hand.splice(cardIdx, 1);
  state.discardPile.push(card);
  state.topCard = card;

  // Update active color
  if (cardRequiresColorChoice(card) && chosenColor) {
    state.activeColor = chosenColor;
  } else if (card.color !== null) {
    state.activeColor = card.color;
  }

  // Check winning condition immediately (reaching 0 cards)
  if (currentPlayer.hand.length === 0) {
    currentPlayer.magicPending = false;
    state.magicPenaltyCandidateUid = null;
    state.winnerUid = currentPlayer.uid;
    state.winnerTeamId = state.mode === 'TEAM' ? currentPlayer.teamId : null;

    appendLog(
      state,
      makeLog(
        state.mode === 'TEAM' && currentPlayer.teamId !== null
          ? `${currentPlayer.displayName} emptied their hand! Team ${currentPlayer.teamId + 1} wins the match!`
          : `${currentPlayer.displayName} emptied their hand and wins the match!`,
        'WIN',
        currentPlayer.uid,
      ),
    );
    return { ok: true };
  }

  // Update MAGIC state if player reached 2 cards (or <= 2)
  if (currentPlayer.hand.length <= 2) {
    if (!currentPlayer.calledMagic) {
      currentPlayer.magicPending = true;
      state.magicPenaltyCandidateUid = currentPlayer.uid;
    }
  } else {
    currentPlayer.magicPending = false;
    currentPlayer.calledMagic = false;
  }

  const totalPlayers = state.players.length;
  let steps = 1;

  // Resolve special card effects
  switch (card.type) {
    case 'NUMBER': {
      appendLog(
        state,
        makeLog(`${currentPlayer.displayName} played ${formatCardName(card)}.`, 'PLAY', currentPlayer.uid),
      );
      break;
    }
    case 'REVERSE': {
      state.direction = state.direction === 1 ? -1 : 1;
      if (totalPlayers === 2) {
        steps = 0; // 2-player Reverse grants immediate extra turn to caster
        appendLog(
          state,
          makeLog(
            `${currentPlayer.displayName} played ${formatCardName(card)} — extra turn granted!`,
            'POWER',
            currentPlayer.uid,
          ),
        );
      } else {
        appendLog(
          state,
          makeLog(
            `${currentPlayer.displayName} played ${formatCardName(card)} — direction is now ${state.direction === 1 ? 'Clockwise →' : 'Counter-Clockwise ←'}.`,
            'POWER',
            currentPlayer.uid,
          ),
        );
      }
      break;
    }
    case 'BLOCK': {
      steps = 2;
      const skippedSeat = advanceSeatIndex(state.currentTurnSeat, totalPlayers, state.direction, 1);
      const skippedPlayer = state.players[skippedSeat];
      appendLog(
        state,
        makeLog(
          `${currentPlayer.displayName} played ${formatCardName(card)} — ${skippedPlayer.displayName} is blocked!`,
          'POWER',
          currentPlayer.uid,
        ),
      );
      break;
    }
    case 'DRAW_2': {
      state.drawStack += 2;
      state.stackTier = 2;
      appendLog(
        state,
        makeLog(
          `${currentPlayer.displayName} played ${formatCardName(card)} (Stack: +${state.drawStack}).`,
          'POWER',
          currentPlayer.uid,
        ),
      );
      break;
    }
    case 'GOLD_DRAW_4':
    case 'GOLD_DRAW_6':
    case 'GOLD_DRAW_8':
    case 'GOLD_DRAW_WILD': {
      const amount = getDrawAmountForType(card.type);
      const tier = getStackTierForType(card.type);
      state.drawStack += amount;
      state.stackTier = tier;
      appendLog(
        state,
        makeLog(
          `${currentPlayer.displayName} played ${formatCardName(card)} → Color: ${state.activeColor} (Stack: +${state.drawStack}).`,
          'POWER',
          currentPlayer.uid,
        ),
      );
      break;
    }
    case 'WILD': {
      appendLog(
        state,
        makeLog(
          `${currentPlayer.displayName} played STANDARD WILD → Active color is now ${state.activeColor}.`,
          'POWER',
          currentPlayer.uid,
        ),
      );
      break;
    }
    case 'GOLD_SHUFFLE': {
      // Collect all cards currently held in every active player's hand, shuffle, and deal back evenly
      const pool: Card[] = [];
      for (const p of state.players) {
        pool.push(...p.hand);
        p.hand = [];
        p.magicPending = false;
        p.calledMagic = false;
      }
      const shuffledPool = shuffleCards(pool);
      const startSeat = advanceSeatIndex(state.currentTurnSeat, totalPlayers, state.direction, 1);
      for (let i = 0; i < shuffledPool.length; i++) {
        const targetSeat = advanceSeatIndex(startSeat, totalPlayers, state.direction, i % totalPlayers);
        state.players[targetSeat].hand.push(shuffledPool[i]);
      }
      // Update MAGIC eligibility if any player ended with <= 2 cards after shuffle
      state.magicPenaltyCandidateUid = null;
      for (const p of state.players) {
        if (p.hand.length <= 2 && p.hand.length > 0) {
          p.magicPending = true;
        }
      }
      appendLog(
        state,
        makeLog(
          `${currentPlayer.displayName} played GOLD SHUFFLE! All ${shuffledPool.length} held cards were shuffled and dealt evenly.`,
          'POWER',
          currentPlayer.uid,
        ),
      );
      break;
    }
  }

  state.currentTurnSeat = advanceSeatIndex(
    state.currentTurnSeat,
    totalPlayers,
    state.direction,
    steps,
  );
  state.turnNumber += 1;

  return { ok: true };
}

/**
 * Draw action:
 * - If drawStack > 0: player accepts and draws the entire accumulated drawStack, stack resets, turn passes.
 * - If drawStack === 0: player draws 1 card from the draw pile and passes turn to the next player.
 */
export function drawOrAcceptPenaltyAction(
  state: ServerGameState,
  playerUid: string,
): { ok: boolean; error?: string } {
  if (state.winnerUid) {
    return { ok: false, error: 'Match has already ended.' };
  }

  const currentPlayer = state.players[state.currentTurnSeat];
  if (!currentPlayer || currentPlayer.uid !== playerUid) {
    return { ok: false, error: 'It is not your turn.' };
  }

  // Next player is taking an action: resolve unclaimed MAGIC penalty on previous player if any
  resolveUnclaimedMagicPenalty(state);

  if (state.drawStack > 0) {
    const count = state.drawStack;
    const drawn = drawCardsFromPile(state, count);
    currentPlayer.hand.push(...drawn);
    state.drawStack = 0;
    state.stackTier = null;

    if (currentPlayer.hand.length > 2) {
      currentPlayer.magicPending = false;
      currentPlayer.calledMagic = false;
    }

    appendLog(
      state,
      makeLog(
        `${currentPlayer.displayName} drew +${drawn.length} penalty cards and ended their turn.`,
        'DRAW',
        currentPlayer.uid,
      ),
    );
  } else {
    const drawn = drawCardsFromPile(state, 1);
    currentPlayer.hand.push(...drawn);

    if (currentPlayer.hand.length > 2) {
      currentPlayer.magicPending = false;
      currentPlayer.calledMagic = false;
    }

    appendLog(
      state,
      makeLog(`${currentPlayer.displayName} drew 1 card and passed.`, 'DRAW', currentPlayer.uid),
    );
  }

  state.currentTurnSeat = advanceSeatIndex(
    state.currentTurnSeat,
    state.players.length,
    state.direction,
    1,
  );
  state.turnNumber += 1;

  return { ok: true };
}

/**
 * Computes a smart legal move for a CPU bot seat.
 */
export function chooseBotMove(
  state: ServerGameState,
  botPlayer: GamePlayerState,
): { action: 'PLAY'; cardId: string; chosenColor?: CardColor } | { action: 'DRAW' } {
  const playable = botPlayer.hand.filter(
    (c) =>
      isCardPlayable(
        c,
        botPlayer.hand.length,
        state.topCard,
        state.activeColor,
        state.drawStack,
        state.stackTier,
      ).valid,
  );

  if (playable.length === 0) {
    return { action: 'DRAW' };
  }

  // Prefer number cards or matching colored cards first; save big gold cards or stack when needed
  const sorted = [...playable].sort((a, b) => {
    const score = (c: Card): number => {
      if (state.drawStack > 0) return getDrawAmountForType(c.type); // prefer lowest valid stack card
      if (c.type === 'NUMBER') return 1;
      if (c.suiteColor !== 'GOLD' && c.suiteColor !== 'WILD') return 2;
      if (c.type === 'WILD') return 3;
      return 4;
    };
    return score(a) - score(b);
  });

  const chosen = sorted[0];

  // Pick the most frequent color in bot's remaining hand
  const counts: Record<CardColor, number> = { BROWN: 0, PINK: 0, ORANGE: 0, BLACK: 0 };
  for (const c of botPlayer.hand) {
    if (c.id !== chosen.id && c.color) {
      counts[c.color]++;
    }
  }
  const bestColor = (['BROWN', 'PINK', 'ORANGE', 'BLACK'] as CardColor[]).sort(
    (a, b) => counts[b] - counts[a],
  )[0];

  return {
    action: 'PLAY',
    cardId: chosen.id,
    chosenColor: cardRequiresColorChoice(chosen) ? bestColor : undefined,
  };
}

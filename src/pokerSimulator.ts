import { Card } from './types';
import { evaluateBestHand, compareScoreArrays } from './pokerEvaluator';

/**
 * Simulates the win percentage (equity) of a hand against a given number of active opponents.
 * Evaluates the player's 2 hole cards alongside known community cards (0, 3, 4, or 5).
 * 
 * Runs a fast Monte Carlo simulation to keep frames smooth and responsive (< 1-3ms latency).
 */
export function calculateWinPercentage(
  myCards: Card[],
  communityCards: Card[],
  activeOpponentsCount: number,
  iterations = 350
): { winPr: number; tiePr: number; totalEquity: number } {
  // Guard clause for early game or missing state
  if (!myCards || myCards.length === 0) {
    return { winPr: 0, tiePr: 0, totalEquity: 0 };
  }
  
  // If everyone else folded, we win 100%
  if (activeOpponentsCount <= 0) {
    return { winPr: 100, tiePr: 0, totalEquity: 100 };
  }

  // 1. Build a full 52-card standard deck
  const suits: Card['suit'][] = ['hearts', 'diamonds', 'clubs', 'spades'];
  const ranks: Card['rank'][] = [
    '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'
  ];
  
  const fullDeck: Card[] = [];
  for (const suit of suits) {
    for (let rIdx = 0; rIdx < ranks.length; rIdx++) {
      const rank = ranks[rIdx];
      const value = rIdx + 2; // '2' maps to 2, ..., 'A' to 14
      fullDeck.push({ suit, rank, value });
    }
  }

  // 2. Exclude known cards (player's hole cards + community cards)
  const isSameCard = (c1: Card, c2: Card) => c1.rank === c2.rank && c1.suit === c2.suit;
  const knownCards = [...myCards, ...communityCards];
  const remainingDeck = fullDeck.filter(
    deckCard => !knownCards.some(known => isSameCard(known, deckCard))
  );

  let winsCount = 0;
  let tiesCount = 0;

  const communityCardsNeeded = 5 - communityCards.length;
  const cardsPerOpponent = 2;
  const totalCardsNeeded = communityCardsNeeded + (activeOpponentsCount * cardsPerOpponent);

  // Safety break if the deck doesn't have enough cards to deal
  if (remainingDeck.length < totalCardsNeeded) {
    return { winPr: 0, tiePr: 0, totalEquity: 0 };
  }

  // 3. Run Monte Carlo trials
  for (let t = 0; t < iterations; t++) {
    // Copy remaining deck and shuffle only what we need to save complexity
    const tempDeck = [...remainingDeck];
    const pickedCards: Card[] = [];

    // Draw the required number of cards randomly from the remaining deck
    for (let i = 0; i < totalCardsNeeded; i++) {
        const randIdx = Math.floor(Math.random() * tempDeck.length);
        pickedCards.push(tempDeck[randIdx]);
        // Swap with the last element and pop to get O(1) deletion and avoid Array.splice
        tempDeck[randIdx] = tempDeck[tempDeck.length - 1];
        tempDeck.pop();
    }

    // Reconstruct simulated community cards
    const simComm = [...communityCards];
    for (let i = 0; i < communityCardsNeeded; i++) {
      simComm.push(pickedCards[i]);
    }

    // Evaluate our player's best hand
    const myBestPool = [...myCards, ...simComm];
    const myBestHand = evaluateBestHand(myBestPool);

    let isMyHandBest = true;
    let opTies = 0;

    // Evaluate each active opponent
    let pickedIndex = communityCardsNeeded;
    for (let op = 0; op < activeOpponentsCount; op++) {
      const opHoleCards = [pickedCards[pickedIndex], pickedCards[pickedIndex + 1]];
      pickedIndex += 2;

      const opBestPool = [...opHoleCards, ...simComm];
      const opBestHand = evaluateBestHand(opBestPool);

      const comparison = compareScoreArrays(myBestHand.scoreArray, opBestHand.scoreArray);
      if (comparison < 0) {
        // Our player is beaten by this opponent
        isMyHandBest = false;
        break;
      } else if (comparison === 0) {
        // We tied with this opponent
        opTies++;
      }
    }

    if (isMyHandBest) {
      if (opTies > 0) {
        // Split pot
        tiesCount++;
        winsCount += 1.0 / (opTies + 1);
      } else {
        winsCount++;
      }
    }
  }

  const winPr = (winsCount / iterations) * 100;
  const tiePr = (tiesCount / iterations) * 100;

  return {
    winPr: Math.round(winPr * 10) / 10,
    tiePr: Math.round(tiePr * 10) / 10,
    totalEquity: Math.round(((winsCount) / iterations) * 100 * 10) / 10
  };
}

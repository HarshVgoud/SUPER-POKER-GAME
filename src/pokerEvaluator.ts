import { Card } from './types';

// Representation of a rated 5-card hand
export interface EvaluatedHand {
  rank: number; // 1 = High Card, 2 = One Pair, ..., 10 = Royal Flush
  typeString: string; // e.g. "Full House", "Flush"
  description: string; // e.g. "Full House, Kings full of Fives"
  scoreArray: number[]; // Lexicographically comparable array (e.g. [7, 13, 5])
  cards: Card[]; // The 5 cards that make up this combination
}

// Generate all combinations of k items from array
function getCombinations<T>(array: T[], k: number): T[][] {
  const result: T[][] = [];
  function helper(start: number, combo: T[]) {
    if (combo.length === k) {
      result.push([...combo]);
      return;
    }
    for (let i = start; i < array.length; i++) {
      combo.push(array[i]);
      helper(i + 1, combo);
      combo.pop();
    }
  }
  helper(0, []);
  return result;
}

// Evaluate a 5-card hand
export function evaluate5CardHand(cards: Card[]): EvaluatedHand {
  if (cards.length !== 5) {
    throw new Error("Evaluation requires exactly 5 cards");
  }

  // Sort descending by value
  const sorted = [...cards].sort((a, b) => b.value - a.value);
  const values = sorted.map(c => c.value);
  const suits = sorted.map(c => c.suit);

  const isFlush = suits.every(s => s === suits[0]);

  // Straight check: standard or Ace-low
  let isStraight = false;
  let straightHigh = 0;

  // Let's check standard straight (e.g. consecutive values)
  const uniqueValues = Array.from(new Set(values)).sort((a, b) => b - a);
  if (uniqueValues.length === 5) {
    if (uniqueValues[0] - uniqueValues[4] === 4) {
      isStraight = true;
      straightHigh = uniqueValues[0];
    } else if (
      uniqueValues[0] === 14 && // Ace
      uniqueValues[1] === 5 &&
      uniqueValues[2] === 4 &&
      uniqueValues[3] === 3 &&
      uniqueValues[4] === 2
    ) {
      // Ace-low straight (5, 4, 3, 2, Ace)
      isStraight = true;
      straightHigh = 5;
    }
  }

  // Count value frequencies
  const freq: Record<number, number> = {};
  for (const v of values) {
    freq[v] = (freq[v] || 0) + 1;
  }

  // Groups sorted by frequency descending, then by card value descending
  const groups = Object.keys(freq)
    .map(Number)
    .map(val => ({ val, count: freq[val] }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.val - a.val;
    });

  const counts = groups.map(g => g.count);

  let rank = 1;
  let typeString = "High Card";
  let description = "";
  let scoreArray: number[] = [];

  const rankNames: Record<number, string> = {
    2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight",
    9: "Nine", 10: "Ten", 11: "Jack", 12: "Queen", 13: "King", 14: "Ace"
  };
  const rankPlural: Record<number, string> = {
    2: "Twos", 3: "Threes", 4: "Fours", 5: "Fives", 6: "Sixes", 7: "Sevens", 8: "Eights",
    9: "Nines", 10: "Tens", 11: "Jacks", 12: "Queens", 13: "Kings", 14: "Aces"
  };

  if (isStraight && isFlush) {
    if (straightHigh === 14) {
      rank = 10;
      typeString = "Royal Flush";
      description = "Royal Flush";
      scoreArray = [10];
    } else {
      rank = 9;
      typeString = "Straight Flush";
      description = `Straight Flush, ${rankNames[straightHigh]} high`;
      scoreArray = [9, straightHigh];
    }
  } else if (counts[0] === 4) {
    rank = 8;
    typeString = "Four of a Kind";
    description = `Four of a Kind, ${rankPlural[groups[0].val]} with a ${rankNames[groups[1].val]} kicker`;
    scoreArray = [8, groups[0].val, groups[1].val];
  } else if (counts[0] === 3 && counts[1] === 2) {
    rank = 7;
    typeString = "Full House";
    description = `Full House, ${rankPlural[groups[0].val]} full of ${rankPlural[groups[1].val]}`;
    scoreArray = [7, groups[0].val, groups[1].val];
  } else if (isFlush) {
    rank = 6;
    typeString = "Flush";
    description = `Flush, ${rankNames[sorted[0].value]} high`;
    scoreArray = [6, ...values];
  } else if (isStraight) {
    rank = 5;
    typeString = "Straight";
    description = `Straight, ${rankNames[straightHigh]} high`;
    scoreArray = [5, straightHigh];
  } else if (counts[0] === 3) {
    rank = 4;
    typeString = "Three of a Kind";
    description = `Three of a Kind, ${rankPlural[groups[0].val]} with ${rankNames[groups[1].val]} and ${rankNames[groups[2].val]} kickers`;
    scoreArray = [4, groups[0].val, groups[1].val, groups[2].val];
  } else if (counts[0] === 2 && counts[1] === 2) {
    rank = 3;
    typeString = "Two Pair";
    description = `Two Pair, ${rankPlural[groups[0].val]} and ${rankPlural[groups[1].val]} with a ${rankNames[groups[2].val]} kicker`;
    scoreArray = [3, groups[0].val, groups[1].val, groups[2].val];
  } else if (counts[0] === 2) {
    rank = 2;
    typeString = "One Pair";
    description = `One Pair of ${rankPlural[groups[0].val]} with ${rankNames[groups[1].val]}, ${rankNames[groups[2].val]}, and ${rankNames[groups[3].val]} kickers`;
    scoreArray = [2, groups[0].val, groups[1].val, groups[2].val, groups[3].val];
  } else {
    rank = 1;
    typeString = "High Card";
    description = `High Card, ${rankNames[values[0]]} kicker`;
    scoreArray = [1, ...values];
  }

  return {
    rank,
    typeString,
    description,
    scoreArray,
    cards: sorted
  };
}

// Evaluate a pool of 7 (or fewer) cards, returning the best 5-card EvaluatedHand
export function evaluateBestHand(pool: Card[]): EvaluatedHand {
  if (pool.length < 5) {
    // If we have fewer than 5 cards, cannot evaluate a 5-card combination.
    // Return a dummy high card evaluation for robustness.
    const sorted = [...pool].sort((a, b) => b.value - a.value);
    const scoreArray = sorted.map(c => c.value);
    return {
      rank: 1,
      typeString: "High Card",
      description: pool.length > 0 ? `High Card, ${sorted[0].rank}` : "No cards",
      scoreArray: scoreArray.length > 0 ? scoreArray : [0],
      cards: sorted
    };
  }

  // Get all 5-card combinations from the pool
  const combos = getCombinations(pool, 5);
  let bestHand: EvaluatedHand | null = null;

  for (const combo of combos) {
    const evalResult = evaluate5CardHand(combo);
    if (!bestHand) {
      bestHand = evalResult;
    } else {
      // Compare scores lexicographically
      if (compareScoreArrays(evalResult.scoreArray, bestHand.scoreArray) > 0) {
        bestHand = evalResult;
      }
    }
  }

  return bestHand!;
}

// Compare two score arrays lexicographically. Returns 1 if a > b, -1 if a < b, 0 if a === b
export function compareScoreArrays(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const valA = a[i] !== undefined ? a[i] : 0;
    const valB = b[i] !== undefined ? b[i] : 0;
    if (valA > valB) return 1;
    if (valA < valB) return -1;
  }
  return 0;
}

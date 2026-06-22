import express from 'express';
import { createServer } from 'http';
import { Server, Socket } from 'socket.io';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';

import { Card, PokerPlayer, PokerRoomState, GameStage, UserProfile } from './src/types';
import { evaluateBestHand } from './src/pokerEvaluator';
import {
  getUser,
  createGuestUser,
  signUpUser,
  loginUser,
  updateUserEconomy
} from './server_db';

// Load environment variables
dotenv.config();

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = 3000;

app.use(express.json());

// ==========================================
// API REST ENDPOINTS (Authentication & Economy)
// ==========================================

// Guest Login
app.post('/api/auth/guest', (req, res) => {
  const { customName } = req.body;
  const user = createGuestUser(customName);
  res.json({ success: true, user });
});

// User Sign-up
app.post('/api/auth/register', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Username and password required' });
  }
  const result = signUpUser(username, password);
  if (result.success) {
    res.json(result);
  } else {
    res.status(400).json(result);
  }
});

// User Login
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const result = loginUser(username, password);
  if (result.success) {
    res.json(result);
  } else {
    res.status(401).json(result);
  }
});

// User Profile
app.get('/api/user/profile/:userId', (req, res) => {
  const user = getUser(req.params.userId);
  if (user) {
    res.json({ success: true, user });
  } else {
    res.status(404).json({ success: false, message: 'User not found' });
  }
});

// borrow a credit loan (limit: 10,000 total borrowed, with a 10% interest charge)
app.post('/api/user/loan', (req, res) => {
  const { userId, amount } = req.body;
  const user = getUser(userId);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  const numericAmount = Number(amount);
  if (isNaN(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid loan amount' });
  }

  const currentLoan = user.loanAmount;
  const maxBorrowable = 10000 - currentLoan;

  if (numericAmount > maxBorrowable) {
    return res.status(400).json({
      success: false,
      message: `Maximum additional loan limit is ${maxBorrowable}. Total active loan limit is 10,000.`
    });
  }

  // Loan interest: 10% interest rate is added to the active loan balance
  const chargedAmount = Math.round(numericAmount * 1.10);
  const updatedCoins = user.coins + numericAmount;
  const updatedLoan = currentLoan + chargedAmount;

  const updatedProfile = updateUserEconomy(userId, {
    coins: updatedCoins,
    loanAmount: updatedLoan
  });

  res.json({
    success: true,
    message: `Borrowed ${numericAmount} coins. Added ${chargedAmount} (incl. 10% interest) to active debt.`,
    user: updatedProfile
  });
});

// Manual repayment of a loan (using existing coins)
app.post('/api/user/repay', (req, res) => {
  const { userId, amount } = req.body;
  const user = getUser(userId);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  const numericAmount = Number(amount);
  if (isNaN(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid repayment amount' });
  }

  if (user.coins < numericAmount) {
    return res.status(400).json({ success: false, message: 'Insufficient coins in your wallet' });
  }

  if (user.loanAmount <= 0) {
    return res.status(400).json({ success: false, message: 'You do not have any active loans to repay' });
  }

  const payAmount = Math.min(numericAmount, user.loanAmount);
  const updatedCoins = user.coins - payAmount;
  const updatedLoan = user.loanAmount - payAmount;

  const updatedProfile = updateUserEconomy(userId, {
    coins: updatedCoins,
    loanAmount: updatedLoan
  });

  res.json({
    success: true,
    message: `Repaid ${payAmount} coins of your loan.`,
    user: updatedProfile
  });
});

// Spin Wheel Endpoint: 12-hour cool down with auto-deduct loan repayment if in debt
app.post('/api/user/spin', (req, res) => {
  const { userId } = req.body;
  const user = getUser(userId);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  const now = new Date();
  if (user.lastSpinTime) {
    const lastSpin = new Date(user.lastSpinTime);
    const hoursSince = (now.getTime() - lastSpin.getTime()) / (1000 * 60 * 60);
    if (hoursSince < 12) {
      const remainingMinutes = Math.round((12 - hoursSince) * 60);
      const hours = Math.floor(remainingMinutes / 60);
      const mins = remainingMinutes % 60;
      return res.status(400).json({
        success: false,
        message: `Wheel is on cooldown! Try again in ${hours}h ${mins}m.`
      });
    }
  }

  // Spin reward: random coins between 1,000 and 6,000
  const baseReward = Math.floor(1000 + Math.random() * 5001);
  let finalAddedCoins = baseReward;
  let repaymentMade = 0;
  let updatedLoan = user.loanAmount;

  // Auto-deduct for loan debt (let's deduct 25% of rewards or up to the loan amount)
  if (user.loanAmount > 0) {
    repaymentMade = Math.min(Math.round(baseReward * 0.25), user.loanAmount);
    updatedLoan = user.loanAmount - repaymentMade;
    finalAddedCoins = baseReward - repaymentMade;
  }

  const updatedCoins = user.coins + finalAddedCoins;
  const updatedProfile = updateUserEconomy(userId, {
    coins: updatedCoins,
    loanAmount: updatedLoan,
    lastSpinTime: now.toISOString()
  });

  res.json({
    success: true,
    reward: baseReward,
    repaymentDeducted: repaymentMade,
    finalClaimed: finalAddedCoins,
    user: updatedProfile
  });
});


// ==========================================
// WEBSOCKET MULTIPLAYER GAME STORAGE & LOGIC
// ==========================================

interface ExtendedRoomState extends PokerRoomState {
  deck: Card[];
  dealerTipJar: number; // accumulated tips for dealer
  socketMap: Record<string, string>; // socketId -> userId
  disconnectTimeouts: Record<string, NodeJS.Timeout>; // userId -> Reconnect Timer
  turnTimeout: NodeJS.Timeout | null; // active player timer
}

const activeRooms: Record<string, ExtendedRoomState> = {};

// Helper Card Constants
function createDeck(): Card[] {
  const suits: Card['suit'][] = ['hearts', 'diamonds', 'clubs', 'spades'];
  const ranks: Card['rank'][] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const values = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const deck: Card[] = [];
  for (const suit of suits) {
    for (let i = 0; i < ranks.length; i++) {
      deck.push({ suit, rank: ranks[i], value: values[i] });
    }
  }
  return deck;
}

function shuffleDeck(deck: Card[]) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
}

// Log a room message
function logRoom(room: ExtendedRoomState, message: string) {
  room.logs.push(`[${new Date().toLocaleTimeString()}] ${message}`);
  if (room.logs.length > 50) {
    room.logs.shift();
  }
}

// Security wrapper: only send own cards + general board cards
function getSanitizedRoomState(room: ExtendedRoomState, socketId: string): PokerRoomState {
  const userId = room.socketMap[socketId];
  const sanitizedPlayers = room.players.map(p => {
    // If we are in showdown, reveal all cards of active (non-folded) players
    if (room.gameStage === 'showdown') {
      return {
        ...p,
        cards: p.isFolded ? [] : p.cards
      };
    }
    // Otherwise, only send cards if they belong to this user
    return {
      ...p,
      cards: p.id === userId ? p.cards : []
    };
  });

  return {
    roomCode: room.roomCode,
    hostId: room.hostId,
    gameStage: room.gameStage,
    players: sanitizedPlayers,
    communityCards: room.communityCards,
    pot: room.pot,
    currentBet: room.currentBet,
    activePlayerIndex: room.activePlayerIndex,
    dealerIndex: room.dealerIndex,
    smallBlindAmount: room.smallBlindAmount,
    bigBlindAmount: room.bigBlindAmount,
    turnTimer: room.turnTimer,
    logs: room.logs,
    winnerResult: room.winnerResult
  };
}

// Broadcast game state safely to everyone in room individually to ensure pocket card security
function broadcastRoomState(room: ExtendedRoomState) {
  const sockets = io.sockets.adapter.rooms.get(room.roomCode);
  if (!sockets) return;

  for (const sid of sockets) {
    const clientSocket = io.sockets.sockets.get(sid);
    if (clientSocket) {
      clientSocket.emit('roomStateUpdate', getSanitizedRoomState(room, sid));
    }
  }
}

// Check if a player has any debt. If so, deduct up to 20% of winnings to repay debt.
function applyAutoLoanDeduction(userId: string, wonAmount: number): { netGain: number; repaid: number } {
  const user = getUser(userId);
  if (!user || user.loanAmount <= 0) {
    return { netGain: wonAmount, repaid: 0 };
  }

  // Deduct up to 20% of won amount or full remaining debt
  const repayment = Math.min(Math.round(wonAmount * 0.20), user.loanAmount);
  const remainingReward = wonAmount - repayment;

  updateUserEconomy(userId, {
    coins: user.coins + remainingReward,
    loanAmount: user.loanAmount - repayment
  });

  return { netGain: remainingReward, repaid: repayment };
}

// ==========================================
// GAME ENGINE LOOPS
// ==========================================

// Starts a new Hand of Poker
function startHand(room: ExtendedRoomState) {
  // Clear any existing turn timers
  if (room.turnTimeout) {
    clearTimeout(room.turnTimeout);
    room.turnTimeout = null;
  }

  // Reset players for new hand
  room.players.forEach(p => {
    p.currentBet = 0;
    p.isFolded = false;
    p.isAllIn = false;
    p.hasActed = false;
    p.cards = [];
    
    // Fetch fresh profile details from DB to make sure balances sync!
    const freshProfile = getUser(p.id);
    if (freshProfile) {
      p.coins = freshProfile.coins;
    }
  });

  // Filter out online players who have 0 coins!
  const brokePlayers = room.players.filter(p => p.coins <= 0);
  if (brokePlayers.length > 0) {
    brokePlayers.forEach(p => {
      logRoom(room, `${p.username} has 0 coins and is forced to reload/borrow to sit in.`);
    });
  }

  const eligiblePlayers = room.players.filter(p => p.coins > 0 && p.isOnline);
  if (eligiblePlayers.length < 2) {
    room.gameStage = 'lobby';
    logRoom(room, "Not enough active players with coins to play. Hand stopped.");
    broadcastRoomState(room);
    return;
  }

  logRoom(room, "--- A NEW HAND BEGINS ---");

  // Determine dealer position (rotate to next online player)
  let nextDealerIdx = room.dealerIndex;
  do {
    nextDealerIdx = (nextDealerIdx + 1) % room.players.length;
  } while (
    (!room.players[nextDealerIdx].isOnline || room.players[nextDealerIdx].coins <= 0) &&
    nextDealerIdx !== room.dealerIndex
  );
  room.dealerIndex = nextDealerIdx;

  // Mark who is dealer
  room.players.forEach((p, idx) => {
    p.isDealer = idx === room.dealerIndex;
    p.isSmallBlind = false;
    p.isBigBlind = false;
  });

  // Setup blinds
  let sbIdx: number;
  let bbIdx: number;

  const activePlayers = room.players.filter(p => p.isOnline && p.coins > 0);
  
  if (activePlayers.length === 2) {
    // Heads-up: Dealer is SB, other is BB
    sbIdx = room.dealerIndex;
    const otherIdx = room.players.findIndex((p, idx) => idx !== sbIdx && p.isOnline && p.coins > 0);
    bbIdx = otherIdx;
  } else {
    // Normal: SB is next left to dealer, BB is next left to SB
    let s = (room.dealerIndex + 1) % room.players.length;
    while (!room.players[s].isOnline || room.players[s].coins <= 0) {
      s = (s + 1) % room.players.length;
    }
    sbIdx = s;

    let b = (sbIdx + 1) % room.players.length;
    while (!room.players[b].isOnline || room.players[b].coins <= 0) {
      b = (b + 1) % room.players.length;
    }
    bbIdx = b;
  }

  room.players[sbIdx].isSmallBlind = true;
  room.players[bbIdx].isBigBlind = true;

  // Collect Blinds
  const sbAmount = Math.min(room.smallBlindAmount, room.players[sbIdx].coins);
  const bbAmount = Math.min(room.bigBlindAmount, room.players[bbIdx].coins);

  // Deduct
  room.players[sbIdx].coins -= sbAmount;
  room.players[sbIdx].currentBet = sbAmount;
  room.players[sbIdx].isAllIn = room.players[sbIdx].coins === 0;
  if (room.players[sbIdx].isAllIn) logRoom(room, `${room.players[sbIdx].username} goes SB All-In with ${sbAmount}!`);

  room.players[bbIdx].coins -= bbAmount;
  room.players[bbIdx].currentBet = bbAmount;
  room.players[bbIdx].isAllIn = room.players[bbIdx].coins === 0;
  if (room.players[bbIdx].isAllIn) logRoom(room, `${room.players[bbIdx].username} goes BB All-In with ${bbAmount}!`);

  // Update DB balances for blinds
  updateUserEconomy(room.players[sbIdx].id, { coins: room.players[sbIdx].coins });
  updateUserEconomy(room.players[bbIdx].id, { coins: room.players[bbIdx].coins });

  room.pot = sbAmount + bbAmount;
  room.currentBet = Math.max(sbAmount, bbAmount);

  // Deal Cards
  room.deck = createDeck();
  shuffleDeck(room.deck);

  room.players.forEach(p => {
    if (p.isOnline && p.coins >= 0 && !p.isFolded) { // wait, brokes aren't in this hand
      const cardsInHandCount = p.coins === 0 && p.currentBet === 0 ? 0 : 2; // if they didn't join blinds fold/out
      if (cardsInHandCount === 2) {
        p.cards = [room.deck.pop()!, room.deck.pop()!];
      } else {
        p.isFolded = true;
      }
    } else {
      p.isFolded = true;
    }
  });

  room.communityCards = [];
  room.gameStage = 'preflop';
  room.winnerResult = null;

  logRoom(room, `Dealer button is at ${room.players[room.dealerIndex].username}.`);
  logRoom(room, `${room.players[sbIdx].username} posts Small Blind ${sbAmount}.`);
  logRoom(room, `${room.players[bbIdx].username} posts Big Blind ${bbAmount}.`);

  // First turn is to the left of BB (or dealer if heads-up SB acts first preflop)
  let startingPlayerIdx: number;
  if (activePlayers.length === 2) {
    startingPlayerIdx = sbIdx; // SB acts first preflop in heads-up
  } else {
    startingPlayerIdx = (bbIdx + 1) % room.players.length;
    while (!room.players[startingPlayerIdx].isOnline || room.players[startingPlayerIdx].isFolded || room.players[startingPlayerIdx].isAllIn) {
      startingPlayerIdx = (startingPlayerIdx + 1) % room.players.length;
    }
  }

  // Clear ready labels
  room.players.forEach(p => { p.hasActed = false; });

  startTurn(room, startingPlayerIdx);
}

// Set up turn for specified active player
function startTurn(room: ExtendedRoomState, playerIndex: number) {
  if (room.turnTimeout) {
    clearTimeout(room.turnTimeout);
    room.turnTimeout = null;
  }

  // Check if hand is already won by only one remaining active player
  const activeUnfolded = room.players.filter(p => !p.isFolded);
  if (activeUnfolded.length === 1) {
    endHandWithSingleWinner(room, activeUnfolded[0]);
    return;
  }

  // Check if betting is done for this stage (or everyone except 1 player is All-In)
  const activeBettablePlayers = room.players.filter(p => !p.isFolded && !p.isAllIn);
  if (activeBettablePlayers.length <= 1) {
    // If all-ins are present, but no active bets can happen, skip turns and advance the board stages!
    advanceToNextStage(room);
    return;
  }

  room.activePlayerIndex = playerIndex;
  
  // Clear other players' Turn status
  room.players[playerIndex].hasActed = false;

  // Initialize countdown timer
  room.turnTimer = {
    duration: 30,
    timeLeft: 30
  };

  // Decrement clock interval
  const runTimerStep = () => {
    if (!room.turnTimer) return;
    if (room.turnTimer.timeLeft <= 1) {
      // Timeout triggered! Auto action
      autoActionForTimeout(room, playerIndex);
    } else {
      room.turnTimer.timeLeft -= 1;
      // Broadcast second by second to keep clocks highly responsive
      broadcastRoomState(room);
      room.turnTimeout = setTimeout(runTimerStep, 1000);
    }
  };

  broadcastRoomState(room);
  room.turnTimeout = setTimeout(runTimerStep, 1000);
}

// Automatically folds or checks if active player runs out of time
function autoActionForTimeout(room: ExtendedRoomState, playerIndex: number) {
  const p = room.players[playerIndex];
  logRoom(room, `${p.username} ran out of time!`);

  // Can they Check?
  if (p.currentBet === room.currentBet) {
    logRoom(room, `${p.username} auto-Checks.`);
    p.hasActed = true;
    moveToNextPlayer(room);
  } else {
    // Force Fold
    logRoom(room, `${p.username} auto-Folds.`);
    p.isFolded = true;
    p.hasActed = true;
    moveToNextPlayer(room);
  }
}

// Moves to the next valid player in turn sequence
function moveToNextPlayer(room: ExtendedRoomState) {
  const activeUnfolded = room.players.filter(p => !p.isFolded);
  if (activeUnfolded.length === 1) {
    endHandWithSingleWinner(room, activeUnfolded[0]);
    return;
  }

  // Check if all players have completed actions satisfying betting criteria
  const isBettingComplete = checkBettingRoundComplete(room);
  if (isBettingComplete) {
    advanceToNextStage(room);
    return;
  }

  // Find next player
  let candidate = (room.activePlayerIndex + 1) % room.players.length;
  let loops = 0;
  while (loops < room.players.length) {
    const cp = room.players[candidate];
    if (cp.isOnline && !cp.isFolded && !cp.isAllIn) {
      startTurn(room, candidate);
      return;
    }
    candidate = (candidate + 1) % room.players.length;
    loops++;
  }

  // Safety trigger
  advanceToNextStage(room);
}

// Verifies if a poker betting round has settled
function checkBettingRoundComplete(room: ExtendedRoomState): boolean {
  const playersInHand = room.players.filter(p => !p.isFolded);
  
  // All active players must have acted at least once in this sub-round, 
  // AND their round bets must be equal OR they are All-In.
  const activeNotAllIn = playersInHand.filter(p => !p.isAllIn);
  
  // If everyone in hand is all-in, round is complete!
  if (activeNotAllIn.length === 0) return true;

  // Every non-all-in player must have completed their action
  const allActed = activeNotAllIn.every(p => p.hasActed);
  if (!allActed) return false;

  // Every non-all-in player's bet must equal the target room.currentBet
  const betsMatch = activeNotAllIn.every(p => p.currentBet === room.currentBet);
  return betsMatch;
}

// Advance poker state to next stage (Preflop -> Flop -> Turn -> River -> Showdown)
function advanceToNextStage(room: ExtendedRoomState) {
  // Clear any timers
  if (room.turnTimeout) {
    clearTimeout(room.turnTimeout);
    room.turnTimeout = null;
  }
  room.turnTimer = null;

  // Move individual round bets to the central pot
  room.players.forEach(p => {
    p.currentBet = 0;
    p.hasActed = false;
  });
  room.currentBet = 0;

  // If there's only 1 or 0 non-all-in players who can continue betting, 
  // we deal all remaining boards and proceed straight to showdown!
  const bettersRemaining = room.players.filter(p => !p.isFolded && !p.isAllIn);
  const activeUnfolded = room.players.filter(p => !p.isFolded);

  // Execute stage changes
  if (room.gameStage === 'preflop') {
    room.gameStage = 'flop';
    // Deal 3 Flop cards
    room.communityCards.push(room.deck.pop()!, room.deck.pop()!, room.deck.pop()!);
    logRoom(room, "DEALING THE FLOP: " + room.communityCards.map(c => c.rank + getSuitSymbol(c.suit)).join(' '));
  } else if (room.gameStage === 'flop') {
    room.gameStage = 'turn';
    // Deal 1 Turn card
    room.communityCards.push(room.deck.pop()!);
    logRoom(room, "DEALING THE TURN: " + room.communityCards[3].rank + getSuitSymbol(room.communityCards[3].suit));
  } else if (room.gameStage === 'turn') {
    room.gameStage = 'river';
    // Deal 1 River card
    room.communityCards.push(room.deck.pop()!);
    logRoom(room, "DEALING THE RIVER: " + room.communityCards[4].rank + getSuitSymbol(room.communityCards[4].suit));
  } else if (room.gameStage === 'river') {
    // Proceed to Showdown!
    evaluateAndRunShowdown(room);
    return;
  }

  // If we have active betters remaining, start turn for next round
  if (bettersRemaining.length >= 2) {
    // Turn starts with the SB (or closest to left of dealer still in play)
    let nextTurnIdx = (room.dealerIndex + 1) % room.players.length;
    while (!room.players[nextTurnIdx].isOnline || room.players[nextTurnIdx].isFolded || room.players[nextTurnIdx].isAllIn) {
      nextTurnIdx = (nextTurnIdx + 1) % room.players.length;
    }
    startTurn(room, nextTurnIdx);
  } else {
    // Auto-resolve boards immediately if no more betting is possible
    setTimeout(() => {
      if (room.communityCards.length < 5) {
        logRoom(room, "No further betting possible due to All-In. Resolving board...");
        // Deal remaining up to 5 cards
        while (room.communityCards.length < 5) {
          room.communityCards.push(room.deck.pop()!);
        }
        logRoom(room, "BOARD RUNOUT COMPLETE: " + room.communityCards.map(c => c.rank + getSuitSymbol(c.suit)).join(' '));
      }
      room.gameStage = 'river';
      advanceToNextStage(room);
    }, 2000);
    
    broadcastRoomState(room);
  }
}

// Convert suit code to visual card layout suits
function getSuitSymbol(suit: Card['suit']): string {
  if (suit === 'hearts') return '♥';
  if (suit === 'diamonds') return '♦';
  if (suit === 'clubs') return '♣';
  return '♠';
}

// Standard hand evaluation when cards run out at the River
function evaluateAndRunShowdown(room: ExtendedRoomState) {
  room.gameStage = 'showdown';
  logRoom(room, "--- SHOWDOWN ---");

  const contenders = room.players.filter(p => !p.isFolded);
  const evaluations = contenders.map(p => {
    const fullPool = [...p.cards, ...room.communityCards];
    const bestHand = evaluateBestHand(fullPool);
    return {
      player: p,
      bestHand
    };
  });

  // Log each player's revealed hands
  evaluations.forEach(ev => {
    logRoom(room, `${ev.player.username} shows [${ev.player.cards.map(c => c.rank + getSuitSymbol(c.suit)).join(' ')}] (${ev.bestHand.description})`);
  });

  // Find overall highest score (using our custom comparer)
  let winningEvaluations = [evaluations[0]];

  for (let i = 1; i < evaluations.length; i++) {
    const currentBest = winningEvaluations[0].bestHand;
    const testHand = evaluations[i].bestHand;
    const cmp = testHand.scoreArray.reduce((acc, val, index) => {
      if (acc !== 0) return acc;
      const refVal = currentBest.scoreArray[index] || 0;
      if (val > refVal) return 1;
      if (val < refVal) return -1;
      return 0;
    }, 0);

    // If test hand has exact match, we split, if higher it replaces
    if (cmp > 0) {
      winningEvaluations = [evaluations[i]];
    } else if (cmp === 0) {
      winningEvaluations.push(evaluations[i]);
    }
  }

  // Divvy pot up among winners (splitting ties equally)
  const winShare = Math.floor(room.pot / winningEvaluations.length);
  const remainingClipped = room.pot % winningEvaluations.length; // fractional pocket change goes to first winner

  const winnersLogs: string[] = [];
  const showdownCards: Record<string, Card[]> = {};

  winningEvaluations.forEach((winner, idx) => {
    const extraCent = idx === 0 ? remainingClipped : 0;
    const totalWon = winShare + extraCent;

    // Apply auto loan deduction on winner's pot share
    const { netGain, repaid } = applyAutoLoanDeduction(winner.player.id, totalWon);

    winner.player.coins += netGain;

    if (repaid > 0) {
      winnersLogs.push(`${winner.player.username} wins ${totalWon} coins (${repaid} automatically deducted to repay active loan debt)`);
    } else {
      winnersLogs.push(`${winner.player.username} wins ${totalWon} coins!`);
    }

    // Save showdown reveal cards
    showdownCards[winner.player.username] = winner.player.cards;
  });

  winnersLogs.forEach(wl => logRoom(room, wl));

  room.winnerResult = {
    winners: winningEvaluations.map(e => e.player.username),
    winningHandDescription: winningEvaluations[0].bestHand.description,
    showdownCards
  };

  // Broadcast state
  broadcastRoomState(room);

  // Set timeout of 10 seconds to return to lobby state for user reviews
  setTimeout(() => {
    cleanupHandToLobby(room);
  }, 10000);
}

// Clean up hand state to single player fold winner
function endHandWithSingleWinner(room: ExtendedRoomState, winner: PokerPlayer) {
  room.gameStage = 'showdown';
  logRoom(room, `${winner.username} wins the pot of ${room.pot} coins! (Everyone else folded)`);

  const { netGain, repaid } = applyAutoLoanDeduction(winner.id, room.pot);
  winner.coins += netGain;

  room.winnerResult = {
    winners: [winner.username],
    winningHandDescription: "Everyone folded",
    showdownCards: {
      [winner.username]: winner.cards
    }
  };

  if (repaid > 0) {
    logRoom(room, `${repaid} coins automatically deducted from winnings to repay active debt.`);
  }

  broadcastRoomState(room);

  // Set 6 second cooldown to return players to table
  setTimeout(() => {
    cleanupHandToLobby(room);
  }, 6000);
}

// Return to lobby stage but preserve connected players
function cleanupHandToLobby(room: ExtendedRoomState) {
  room.gameStage = 'lobby';
  room.pot = 0;
  room.communityCards = [];
  room.currentBet = 0;
  room.activePlayerIndex = -1;
  room.winnerResult = null;

  // Reload fresh player coins from user JSON database
  room.players.forEach(p => {
    const user = getUser(p.id);
    if (user) {
      p.coins = user.coins;
    }
    p.currentBet = 0;
    p.isFolded = false;
    p.isAllIn = false;
    p.hasActed = false;
    p.cards = [];
  });

  logRoom(room, "Hand finished. Ready for the next hand! Host can restart when ready.");
  broadcastRoomState(room);
}


// ==========================================
// SOCKET.IO CONNECTION ROUTING
// ==========================================

io.on('connection', (socket: Socket) => {
  console.log(`Socket connected: ${socket.id}`);

  // 1. Join Room Lobby
  socket.on('joinRoom', ({ roomCode, userId, username }: { roomCode: string; userId: string; username: string }) => {
    let room = activeRooms[roomCode];
    
    // Auto-create room if it doesn't exist
    if (!room) {
      room = {
        roomCode,
        hostId: userId,
        gameStage: 'lobby',
        players: [],
        communityCards: [],
        pot: 0,
        currentBet: 0,
        activePlayerIndex: -1,
        dealerIndex: -1,
        smallBlindAmount: 100, // standard small blind
        bigBlindAmount: 200,   // standard big blind
        turnTimer: null,
        logs: [],
        deck: [],
        dealerTipJar: 0,
        socketMap: {},
        disconnectTimeouts: {},
        turnTimeout: null
      };
      activeRooms[roomCode] = room;
    }

    // Assign socket map
    room.socketMap[socket.id] = userId;

    // Check if player already exists in this room (reconnection)
    let playerObj = room.players.find(p => p.id === userId);

    if (playerObj) {
      // Clear disconnect timeouts since they are back
      if (room.disconnectTimeouts[userId]) {
        clearTimeout(room.disconnectTimeouts[userId]);
        delete room.disconnectTimeouts[userId];
      }
      playerObj.isOnline = true;
      logRoom(room, `${username} reconnected.`);
    } else {
      // Create new seat position
      if (room.players.length >= 8) {
        socket.emit('error', 'This table is full (max 8 players).');
        return;
      }

      // Fetch starting coins
      const dbUser = getUser(userId);
      const coins = dbUser ? dbUser.coins : 10000;

      playerObj = {
        id: userId,
        username,
        position: room.players.length, // assign next free index
        coins,
        currentBet: 0,
        isFolded: false,
        isAllIn: false,
        isDealer: false,
        isSmallBlind: false,
        isBigBlind: false,
        isOnline: true,
        hasActed: false,
        cards: []
      };

      room.players.push(playerObj);
      logRoom(room, `${username} joined the lobby at seat #${playerObj.position}.`);
    }

    socket.join(roomCode);
    broadcastRoomState(room);
  });

  // 2. Start Game (Only from Host)
  socket.on('startGame', ({ roomCode, userId }: { roomCode: string; userId: string }) => {
    const room = activeRooms[roomCode];
    if (!room) return;

    if (room.hostId !== userId) {
      socket.emit('error', 'Only the Host can start the game.');
      return;
    }

    const onlinePlayerCount = room.players.filter(p => p.isOnline).length;
    if (onlinePlayerCount < 2) {
      socket.emit('error', 'Need at least 2 players to start a hand.');
      return;
    }

    startHand(room);
  });

  // 3. Tip the Dealer
  socket.on('tipDealer', ({ roomCode, userId, amount }: { roomCode: string; userId: string; amount: number }) => {
    const room = activeRooms[roomCode];
    if (!room) return;

    const player = room.players.find(p => p.id === userId);
    if (!player) return;

    const tipAmount = amount || 100;
    if (player.coins < tipAmount) {
      socket.emit('error', 'Not enough coins to tip the dealer.');
      return;
    }

    // Deduct tip and add to database
    player.coins -= tipAmount;
    updateUserEconomy(userId, { coins: player.coins });

    room.dealerTipJar += tipAmount;

    logRoom(room, `🎩 Dealer Tipped: ${player.username} tipped the dealer ${tipAmount} coins!`);
    io.to(roomCode).emit('dealerTippedAnimation', {
      username: player.username,
      amount: tipAmount,
      totalTipJar: room.dealerTipJar
    });

    broadcastRoomState(room);
  });

  // 4. PLAYER GAME ACTIONS (Fold, Check, Call, Raise, All-In)
  socket.on('playerAction', ({
    roomCode,
    userId,
    action,
    raiseAmount
  }: {
    roomCode: string;
    userId: string;
    action: 'fold' | 'check' | 'call' | 'raise' | 'allin';
    raiseAmount?: number;
  }) => {
    const room = activeRooms[roomCode];
    if (!room) return;

    // Is it indeed this player's turn?
    const currentPlayer = room.players[room.activePlayerIndex];
    if (!currentPlayer || currentPlayer.id !== userId) {
      socket.emit('error', 'It is not your turn yet!');
      return;
    }

    const costToCall = room.currentBet - currentPlayer.currentBet;

    if (action === 'fold') {
      currentPlayer.isFolded = true;
      currentPlayer.hasActed = true;
      logRoom(room, `${currentPlayer.username} Folds.`);
      moveToNextPlayer(room);

    } else if (action === 'check') {
      if (costToCall > 0) {
        socket.emit('error', 'You cannot Check. You must Call or Raise!');
        return;
      }
      currentPlayer.hasActed = true;
      logRoom(room, `${currentPlayer.username} Checks.`);
      moveToNextPlayer(room);

    } else if (action === 'call') {
      if (costToCall <= 0) {
        // Simple fallback to Check
        currentPlayer.hasActed = true;
        logRoom(room, `${currentPlayer.username} Checks (instead of Call).`);
        moveToNextPlayer(room);
        return;
      }

      const betAmt = Math.min(costToCall, currentPlayer.coins);
      currentPlayer.coins -= betAmt;
      currentPlayer.currentBet += betAmt;
      currentPlayer.isAllIn = currentPlayer.coins === 0;
      currentPlayer.hasActed = true;

      updateUserEconomy(userId, { coins: currentPlayer.coins });

      room.pot += betAmt;
      logRoom(room, `${currentPlayer.username} Calls ${betAmt}${currentPlayer.isAllIn ? ' (All-In)' : ''}.`);
      moveToNextPlayer(room);

    } else if (action === 'raise') {
      const raiseVal = Number(raiseAmount);
      if (isNaN(raiseVal) || raiseVal <= 0) {
        socket.emit('error', 'Please specify a valid raise amount.');
        return;
      }

      // Check minimum limits
      const totalRequiredContribution = raiseVal; // raise to value X total
      const additionalRequired = totalRequiredContribution - currentPlayer.currentBet;

      if (additionalRequired > currentPlayer.coins) {
        socket.emit('error', 'You do not have enough coins to cover this raise.');
        return;
      }

      if (totalRequiredContribution <= room.currentBet) {
        socket.emit('error', `A raise must bring your total bet above ${room.currentBet}.`);
        return;
      }

      currentPlayer.coins -= additionalRequired;
      currentPlayer.currentBet = totalRequiredContribution;
      currentPlayer.isAllIn = currentPlayer.coins === 0;
      currentPlayer.hasActed = true;

      updateUserEconomy(userId, { coins: currentPlayer.coins });

      room.pot += additionalRequired;
      room.currentBet = totalRequiredContribution;

      // Reset turn markers for everyone because target currentBet is raised!
      room.players.forEach(p => {
        if (p.id !== userId && !p.isFolded && !p.isAllIn) {
          p.hasActed = false; // Must act again
        }
      });

      logRoom(room, `${currentPlayer.username} Raises to ${totalRequiredContribution}!`);
      moveToNextPlayer(room);

    } else if (action === 'allin') {
      const allInAmt = currentPlayer.coins;
      if (allInAmt <= 0) {
        socket.emit('error', 'No coins left to go All-In.');
        return;
      }

      currentPlayer.currentBet += allInAmt;
      currentPlayer.coins = 0;
      currentPlayer.isAllIn = true;
      currentPlayer.hasActed = true;

      updateUserEconomy(userId, { coins: 0 });

      room.pot += allInAmt;

      // Did all-in increase the leading bet?
      if (currentPlayer.currentBet > room.currentBet) {
        room.currentBet = currentPlayer.currentBet;
        // Raise requires others to re-act
        room.players.forEach(p => {
          if (p.id !== userId && !p.isFolded && !p.isAllIn) {
            p.hasActed = false;
          }
        });
      }

      logRoom(room, `${currentPlayer.username} declares ALL-IN with ${allInAmt}!`);
      moveToNextPlayer(room);
    }
  });

  // 5. DISCONNECT FAILOVER WINDOW (60 SECONDS TO RECONNECT)
  socket.on('disconnect', () => {
    console.log(`Socket disconnected: ${socket.id}`);

    // Clean up rooms
    Object.keys(activeRooms).forEach(roomCode => {
      const room = activeRooms[roomCode];
      const userId = room.socketMap[socket.id];
      if (!userId) return;

      const player = room.players.find(p => p.id === userId);
      if (player) {
        player.isOnline = false;
        logRoom(room, `${player.username} went offline. Start of 60-second recovery timeout.`);

        // Setup clear trigger
        room.disconnectTimeouts[userId] = setTimeout(() => {
          // If 60 seconds expire and they are still offline:
          logRoom(room, `${player.username} failed to reconnect within 60 seconds.`);
          
          if (room.gameStage !== 'lobby' && room.gameStage !== 'showdown') {
            // Fold their cards automatically of active hand
            player.isFolded = true;
            logRoom(room, `${player.username} automatically folds.`);
            
            // If it was their turn, skip automatically
            const curr = room.players[room.activePlayerIndex];
            if (curr && curr.id === userId) {
              moveToNextPlayer(room);
            }
          } else {
            // If in lobby, simply kick player out
            room.players = room.players.filter(p => p.id !== userId);
            logRoom(room, `${player.username} removed from room.`);
          }

          delete room.disconnectTimeouts[userId];
          broadcastRoomState(room);
        }, 60000); // 60 seconds

        broadcastRoomState(room);
      }

      // Cleanup websocket registry
      delete room.socketMap[socket.id];
    });
  });
});


// ==========================================
// VITE AND EXPRESS static compile serving
// ==========================================

const initApp = async () => {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    // SPA routing fallback: serve index.html for all requests
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`POKER Server listening on port ${PORT}`);
  });
};

initApp();

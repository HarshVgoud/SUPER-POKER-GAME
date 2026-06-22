import React, { useState, useEffect, useRef } from 'react';
import { Socket } from 'socket.io-client';
import { PokerRoomState, PokerPlayer, Card } from '../types';
import { Coins, LogOut, ArrowRight, ShieldAlert, Sparkles, Volume2, User2, MessageSquare, AlertCircle, Users, Palette } from 'lucide-react';
import { calculateWinPercentage } from '../pokerSimulator';
import { VEDANT_IMAGE, PARV_IMAGE } from './dealer_images';

interface GameTableProps {
  room: PokerRoomState;
  userId: string;
  socket: Socket;
  onExit: () => void;
}

// Map seat positions relative to table orbit (Percentages from center)
const SEAT_COORDINATES = [
  { top: '80%', left: '50%' },  // Seat 0 - Bottom Center (User focal point)
  { top: '75%', left: '18%' },  // Seat 1 - Bottom Left
  { top: '48%', left: '8%' },   // Seat 2 - Middle Left
  { top: '20%', left: '18%' },  // Seat 3 - Top Left
  { top: '15%', left: '50%' },  // Seat 4 - Top Center
  { top: '20%', left: '82%' },  // Seat 5 - Top Right
  { top: '48%', left: '92%' },  // Seat 6 - Middle Right
  { top: '75%', left: '82%' },  // Seat 7 - Bottom Right
];

const getChipClassForSeat = (sIdx: number) => {
  switch (sIdx) {
    case 0: return "absolute bottom-[110%] left-1/2 -translate-x-1/2 mb-1";
    case 1: return "absolute bottom-[100%] left-[65%] mb-1";
    case 2: return "absolute top-1/2 -translate-y-1/2 left-[110%] ml-1";
    case 3: return "absolute top-[100%] left-[65%] mt-1";
    case 4: return "absolute top-[110%] left-1/2 -translate-x-1/2 mt-1";
    case 5: return "absolute top-[100%] right-[65%] mt-1";
    case 6: return "absolute top-1/2 -translate-y-1/2 right-[110%] mr-1";
    case 7: return "absolute bottom-[100%] right-[65%] mb-1";
    default: return "absolute -top-6";
  }
};

const DEALERS = {
  vedant: {
    name: "VEDANT",
    avatar: (
      <img 
        src={VEDANT_IMAGE} 
        alt="Vedant" 
        className="w-full h-full rounded-full object-cover border-2 border-sky-400 shadow-[0_0_15px_rgba(56,189,248,0.5)]"
        referrerPolicy="no-referrer"
      />
    ),
    quotes: [
      "Welcome to Super Poker! Hit those tables with confidence!",
      "Masterful play! That is how you command the felt!",
      "Thank you for the coins! Dealing you beautiful pocket cards next!",
      "Amazing bluff! Let's keep this momentum flying high!",
      "Vedant is dealing the premium action. Who is stacking the pot?"
    ]
  },
  parv: {
    name: "PARV",
    avatar: (
      <img 
        src={PARV_IMAGE} 
        alt="Parv" 
        className="w-full h-full rounded-full object-cover border-2 border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.5)]"
        referrerPolicy="no-referrer"
      />
    ),
    quotes: [
      "Let's see some brilliant plays! Bluff or value, make it count!",
      "An absolutely smooth moveset! Much appreciated! 🪙",
      "Excellent chips. I am here to deal the heavy action. Let's stack them!",
      "May your equity run high and your cards run hot. Standard Parv service!",
      "Felt Class is now online. Good luck with the next deal, my friend!"
    ]
  }
};

// Helper visual cards
function PlayingCard({ card, faceDown, key }: { card: Card; faceDown?: boolean; key?: React.Key }) {
  if (faceDown) {
    return (
      <div className="w-10 h-14 sm:w-12 sm:h-18 bg-gradient-to-br from-indigo-700 to-slate-900 border-2 border-indigo-400 rounded-lg card-shadow flex items-center justify-center relative overflow-hidden shrink-0 animate-fade-in animate-scale-up">
        {/* Abstract Gold Back Design */}
        <div className="absolute inset-1 border border-indigo-500/30 rounded flex items-center justify-center bg-slate-950/20">
          <div className="w-4 h-6 border-2 border-amber-300/30 rotate-45 flex items-center justify-center">
            <span className="text-[8px] text-amber-300 font-extrabold rotate-[-45deg] font-serif">P</span>
          </div>
        </div>
      </div>
    );
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const suitSymbol = card.suit === 'hearts' ? '♥' : card.suit === 'diamonds' ? '♦' : card.suit === 'clubs' ? '♣' : '♠';

  return (
    <div className="w-10 h-14 sm:w-12 sm:h-18 bg-white border-2 border-slate-300 rounded-lg card-shadow flex flex-col justify-between p-1 select-none shrink-0 text-slate-900 font-mono font-bold animate-scale-up">
      <div className="flex justify-between items-start">
        <span className={`text-xs font-black ${isRed ? 'text-red-600' : 'text-slate-900'}`}>{card.rank}</span>
        <span className={`text-[10px] ${isRed ? 'text-red-500' : 'text-slate-600'}`}>{suitSymbol}</span>
      </div>
      <div className={`text-center text-lg sm:text-2xl font-black ${isRed ? 'text-red-605' : 'text-slate-900'}`}>
        {suitSymbol}
      </div>
      <div className="flex justify-between items-end rotate-180">
        <span className={`text-xs font-black ${isRed ? 'text-red-600' : 'text-slate-900'}`}>{card.rank}</span>
        <span className={`text-[10px] ${isRed ? 'text-red-500' : 'text-slate-600'}`}>{suitSymbol}</span>
      </div>
    </div>
  );
}

export default function GameTable({ room, userId, socket, onExit }: GameTableProps) {
  const [raiseVal, setRaiseVal] = useState<number>(0);
  const [flyTipCoins, setFlyTipCoins] = useState<Array<{ id: number; left: number; top: number }>>([]);
  const [showTipThx, setShowTipThx] = useState(false);
  const [lastTipMsg, setLastTipMsg] = useState('');
  const [selectedDealer, setSelectedDealer] = useState<'vedant' | 'parv'>(() => {
    return (localStorage.getItem('preferred_dealer') as 'vedant' | 'parv') || 'vedant';
  });

  const dealerRef = useRef(selectedDealer);
  useEffect(() => {
    dealerRef.current = selectedDealer;
    localStorage.setItem('preferred_dealer', selectedDealer);
  }, [selectedDealer]);
  
  const logScrollRef = useRef<HTMLDivElement>(null);
  const seedRef = useRef(0);

  const [tableTheme, setTableTheme] = useState<'green' | 'blue'>(() => {
    return (localStorage.getItem('pokerTableTheme') as 'green' | 'blue') || 'green';
  });

  const toggleTableTheme = () => {
    const nextTheme = tableTheme === 'green' ? 'blue' : 'green';
    setTableTheme(nextTheme);
    localStorage.setItem('pokerTableTheme', nextTheme);
  };

  // Find user's virtual poker player seat object
  const players = room.players;
  const myPlayer = players.find(p => p.id === userId);
  const isHost = room.hostId === userId;
  const myIndex = players.findIndex(p => p.id === userId);

  // Calculate live win percentage (equity) using Monte Carlo simulation based on user's private hole cards
  const activeOpponentsCount = players.filter(p => !p.isFolded && p.id !== userId).length;
  const showEquity = myPlayer && !myPlayer.isFolded && room.gameStage !== 'lobby' && myPlayer.cards && myPlayer.cards.length > 0;
  const equityInfo = showEquity
    ? calculateWinPercentage(myPlayer.cards, room.communityCards || [], activeOpponentsCount)
    : { winPr: 0, tiePr: 0, totalEquity: 0 };

  // Calculate current active player
  const activePlayer = room.activePlayerIndex !== -1 ? players[room.activePlayerIndex] : null;
  const isMyTurn = activePlayer && activePlayer.id === userId && room.gameStage !== 'lobby' && room.gameStage !== 'showdown';

  // Minimum required action call cost
  const myCurrentContribution = myPlayer ? myPlayer.currentBet : 0;
  const matchCost = room.currentBet - myCurrentContribution;
  const maxPossibleRaise = myPlayer ? myPlayer.coins + myCurrentContribution : 0;
  const minRaise = room.currentBet + 100; // Raise requires raising above room.currentBet by at least small denomination

  // Auto scroll poker engine log terminal
  useEffect(() => {
    if (logScrollRef.current) {
      logScrollRef.current.scrollTop = logScrollRef.current.scrollHeight;
    }
  }, [room.logs]);

  // Sync / Reset Slider Raise defaults when bets change and when turns change
  useEffect(() => {
    if (isMyTurn && myPlayer) {
      const startRaise = Math.min(maxPossibleRaise, Math.max(room.currentBet + 100, myPlayer.coins / 3));
      setRaiseVal(Math.round(startRaise));
    }
  }, [isMyTurn, room.currentBet]);

  // Setup dealer tip animation receiver listener
  useEffect(() => {
    socket.on('dealerTippedAnimation', (data: { username: string; amount: number; totalTipJar: number }) => {
      // Trigger coins flying to screen center (dealer spot)
      const count = 12;
      const arr = [];
      for (let i = 0; i < count; i++) {
        arr.push({
          id: ++seedRef.current,
          left: 30 + Math.random() * 40,
          top: 80 - Math.random() * 20
        });
      }
      setFlyTipCoins(arr);
      
      const currentDealerId = dealerRef.current;
      const dealerName = DEALERS[currentDealerId].name;
      const quotes = DEALERS[currentDealerId].quotes;
      const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];
      setLastTipMsg(`🎩 ${data.username} tipped ${data.amount} coins! ${dealerName}: "${randomQuote}"`);
      
      setShowTipThx(true);

      // Dismiss flying cards/particles
      setTimeout(() => {
        setFlyTipCoins([]);
      }, 1400);

      setTimeout(() => {
        setShowTipThx(false);
      }, 5000);
    });

    return () => {
      socket.off('dealerTippedAnimation');
    };
  }, [socket]);

  // Execute standard poker player turn action with server emit
  const handleActionEmit = (action: 'fold' | 'check' | 'call' | 'raise' | 'allin', finalRaiseAmount?: number) => {
    socket.emit('playerAction', {
      roomCode: room.roomCode,
      userId,
      action,
      raiseAmount: finalRaiseAmount
    });
  };

  const handleTipDealer = () => {
    socket.emit('tipDealer', {
      roomCode: room.roomCode,
      userId,
      amount: 100
    });
  };

  const handStartReady = () => {
    socket.emit('startGame', {
      roomCode: room.roomCode,
      userId
    });
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col p-4 font-sans select-none relative overflow-x-hidden">
      
      {/* Absolute tip flying coins rendering */}
      {flyTipCoins.map(coin => (
        <div
          key={coin.id}
          style={{
            left: `${coin.left}%`,
            top: `${coin.top}%`,
            transform: 'translate(-50%, -50%)',
            animation: 'fly-to-dealer 1.2s cubic-bezier(0.25, 1, 0.5, 1) forwards'
          }}
          className="absolute w-4 h-4 rounded-full bg-yellow-400 border border-amber-600 shadow-lg text-[9px] font-black text-amber-950 flex items-center justify-center z-50 select-none animate-spin-slow-once"
        >
          $
        </div>
      ))}

      {/* HEADER CONTROLS */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-slate-800/85 backdrop-blur-md border border-slate-750 px-5 py-3.5 rounded-2xl mb-4 shrink-0 max-w-7xl mx-auto w-full shadow-xl">
        <div>
          <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">ROOM CODE</span>
          <h1 className="text-xl font-mono text-emerald-400 font-black tracking-widest leading-none mt-0.5">{room.roomCode}</h1>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-4 flex-wrap justify-end">
          <button
            onClick={toggleTableTheme}
            className="px-3 py-2 bg-slate-750/70 hover:bg-slate-700 border border-slate-705 hover:border-slate-600 rounded-xl text-slate-300 transition flex items-center gap-1.5 text-xs font-bold shadow-md active:scale-95"
            title="Switch Table Felt color"
          >
            <Palette className={`w-3.5 h-3.5 ${tableTheme === 'blue' ? 'text-blue-400 animate-pulse' : 'text-emerald-400 animate-pulse'}`} />
            <span>Felt:</span>
            <span className={`text-[10px] font-mono font-extrabold uppercase tracking-wide px-1.5 py-0.5 rounded ${tableTheme === 'blue' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'}`}>
              {tableTheme === 'blue' ? 'Midnight' : 'Forest'}
            </span>
          </button>

          <button
            onClick={handleTipDealer}
            disabled={room.gameStage === 'lobby'}
            className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 rounded-xl text-xs font-black tracking-wide flex items-center gap-1.5 shadow-lg shadow-amber-500/10 active:scale-95 disabled:opacity-40 transition-all duration-150"
            title="Tip the Dealer 100 🪙"
          >
            <span>🎩 Tip Dealer</span>
            <span className="bg-slate-950/20 px-1.5 py-0.5 rounded-md text-[9px] font-mono">100 🪙</span>
          </button>

          <div className="bg-slate-900/60 border border-slate-700/60 px-4 py-2 rounded-2xl text-xs flex items-center gap-2">
            <Coins className="w-4 h-4 text-emerald-400" />
            <span className="text-slate-400 font-bold">Lobby Pot:</span>
            <span className="font-extrabold text-white font-mono text-sm">{room.pot.toLocaleString()}</span>
          </div>

          <button
            onClick={onExit}
            className="px-3.5 py-2 bg-slate-700/60 border border-slate-650 hover:bg-slate-700 rounded-xl text-slate-300 hover:text-rose-400 hover:border-rose-500/20 transition flex items-center gap-2 text-xs font-bold"
          >
            <LogOut className="w-4 h-4" />
            Lobby
          </button>
        </div>
      </div>

      {/* MAIN CONTAINER */}
      <div className="flex-1 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-4 gap-4 items-stretch overflow-hidden">
        
        {/* LEFT COLUMN: ROOM STATS & CONSOLE TERMINAL (1/4 space) */}
        <div className="lg:col-span-1 flex flex-col gap-3 min-h-[300px] lg:min-h-50 overflow-hidden">
          
          {/* DEALER FEEDBACK TIP MESSAGES */}
          {showTipThx && (
            <div className="bg-slate-900 border border-amber-500/30 p-3.5 rounded-xl text-xs text-amber-300 flex items-start gap-2.5 shadow-xl animate-fade-in animate-scale-up">
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-amber-400 animate-pulse" />
              <div className="font-mono leading-relaxed">{lastTipMsg}</div>
            </div>
          )}

          {/* GAME STAGE AND LOGS TERMINAL */}
          <div className="bg-slate-900/95 border border-slate-850 rounded-2xl flex-1 flex flex-col p-4 overflow-hidden relative">
            <div className="flex items-center justify-between border-b border-slate-850 pb-2 mb-2">
              <span className="text-xs font-bold font-mono tracking-wider text-slate-400 uppercase">TABLE CONSOLE</span>
              <span className="text-[10px] bg-slate-800 text-indigo-400 px-2 py-0.5 rounded-center font-bold uppercase font-mono tracking-wider">
                {room.gameStage}
              </span>
            </div>

            {/* Rolling Logs Panel */}
            <div
              ref={logScrollRef}
              className="flex-1 overflow-y-auto space-y-1.5 text-[11px] font-mono pr-1 text-slate-400 leading-normal select-text max-h-[220px] lg:max-h-none"
            >
              {room.logs.length === 0 ? (
                <div className="text-slate-600 text-center py-6">Waiting for the cards to deal...</div>
              ) : (
                room.logs.map((log, lIdx) => (
                  <div key={lIdx} className="border-b border-slate-900/20 pb-0.5">
                    {log}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* MIDDLE/RIGHT COLUMN: THE POKER RACETRACK TABLE (3/4 space) */}
        <div style={{ containerType: 'inline-size' } as React.CSSProperties} className="lg:col-span-3 bg-gradient-to-b from-zinc-900 via-neutral-950 to-zinc-900 border border-zinc-800/80 rounded-3xl p-6 flex flex-col items-center justify-center relative min-h-[500px] overflow-hidden shadow-2xl animate-fade-in">
          
          {/* Walnut Outer Wood veneer table bezel background */}
          <div className="absolute inset-2 border-2 border-amber-950/20 rounded-[22px] pointer-events-none opacity-40"></div>
          {/* Ambient center spotlight glow overlay */}
          <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[80%] h-[80%] ${tableTheme === 'blue' ? 'bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.08)_0%,transparent_75%)]' : 'bg-[radial-gradient(circle_at_center,rgba(52,211,153,0.06)_0%,transparent_75%)]'} pointer-events-none z-0`}></div>

          {/* THE FELT RACETRACK GRAPHIC */}
          <div className={`poker-felt ${tableTheme === 'blue' ? 'theme-blue' : ''} w-[92%] max-w-[680px] aspect-[2/1] rounded-[220px] relative flex flex-col items-center justify-center select-none`}>
            
            {/* Elegant luxury gold watermark design */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none opacity-[0.14] select-none z-0">
              <div className="border border-amber-400/30 rounded-full p-5 flex flex-col items-center justify-center tracking-widest scale-75 sm:scale-100">
                <div className="w-8 h-8 opacity-90 mb-1 flex items-center justify-center text-amber-400 text-lg">👑</div>
                <span className="text-[10px] uppercase font-bold text-amber-300 tracking-[0.3em]">ROYAL SUITE</span>
                <span className="text-2xl sm:text-3xl font-serif font-black text-amber-400 whitespace-nowrap my-1 tracking-widest uppercase">High Stakes</span>
                <span className="text-[8px] uppercase font-bold text-amber-400 tracking-wider mt-1">Super Poker VIP Club</span>
              </div>
            </div>
            


            {/* BOARD COMMUNITY CARDS SECTION */}
            <div className="flex flex-col items-center gap-1.5 z-10 scale-90 sm:scale-100">
              <span className="text-[9px] text-amber-400/60 font-mono font-black tracking-widest uppercase">COMMUNITY CARDS</span>
              <div className={`flex gap-2 min-h-[56px] sm:min-h-[72px] items-center px-4 py-2 bg-slate-950/40 rounded-2xl border ${tableTheme === 'blue' ? 'border-amber-500/10 shadow-blue-900/10' : 'border-amber-500/15'} shadow-inner relative`}>
                {room.communityCards.length === 0 ? (
                  <div className="flex gap-2 opacity-50">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className={`w-10 h-14 sm:w-12 sm:h-18 rounded-lg border border-dashed ${tableTheme === 'blue' ? 'border-blue-500/25 bg-blue-950/20' : 'border-emerald-500/25 bg-emerald-950/20'} flex items-center justify-center`}>
                        <span className={`text-[10px] ${tableTheme === 'blue' ? 'text-blue-400/30' : 'text-emerald-500/20'} font-bold font-mono`}>Slot</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  room.communityCards.map((card, cIdx) => (
                    <PlayingCard key={cIdx} card={card} />
                  ))
                )}
              </div>
              
              {/* CURRENT TABLE MAXIMUM BET OR WINNER BANNER */}
              {room.gameStage !== 'lobby' && (
                <div className="flex items-center gap-2 mt-2 select-none">
                  <div className="px-3 py-1.5 bg-slate-950/90 border border-emerald-500/30 rounded-xl text-[10px] sm:text-xs font-bold font-mono text-emerald-300 flex items-center gap-1.5 shadow-xl shadow-black/50 animate-scale-up">
                    <span className="inline-flex w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    TOTAL POT: <span className="font-black text-white text-[11px] sm:text-xs">{room.pot.toLocaleString()} 🪙</span>
                  </div>
                  {room.currentBet > 0 && (
                    <div className="px-3 py-1.5 bg-slate-950/90 border border-amber-500/35 rounded-xl text-[10px] sm:text-xs font-bold font-mono text-amber-300 flex items-center gap-1.5 shadow-xl shadow-black/50 animate-scale-up">
                      CALL BET: <span className="font-black text-white text-[11px] sm:text-xs">{room.currentBet.toLocaleString()} 🪙</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* CELEBRATION SHOWDOWN MODAL POPUP */}
            {room.gameStage === 'showdown' && room.winnerResult && (
              <div className="absolute inset-1 sm:inset-4 bg-slate-950/98 rounded-3xl border-2 border-amber-500/40 p-3 sm:p-5 flex flex-col justify-between overflow-hidden z-40 animate-scale-up shadow-[0_0_50px_rgba(245,158,11,0.25)] select-none">
                
                {/* Floating Confetti Elements */}
                {Array.from({ length: 18 }).map((_, i) => (
                  <div
                    key={i}
                    className="absolute w-2 h-3.5 sm:w-2.5 sm:h-4 rounded-sm animate-confetti pointer-events-none opacity-60"
                    style={{
                      left: `${3 + i * 5.4}%`,
                      backgroundColor: i % 4 === 0 ? '#fbbf24' : i % 4 === 1 ? '#10b981' : i % 4 === 2 ? '#3b82f6' : '#ec4899',
                      animationDelay: `${i * 0.18}s`,
                      animationDuration: `${2.2 + (i % 3) * 0.8}s`
                    }}
                  />
                ))}

                {/* Header section with winning design */}
                <div className="flex flex-col items-center mt-1 z-10 shrink-0">
                  <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 px-3 py-1 rounded-full text-amber-400 text-[10px] font-mono tracking-widest uppercase mb-1">
                    <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                    <span>Showdown Showcase</span>
                    <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                  </div>
                  
                  <h3 className="text-xl sm:text-2xl font-black text-white tracking-wider flex items-center gap-2">
                    <span className="text-amber-400 animate-bounce">🏆</span>
                    WINNER RECAP
                    <span className="text-amber-400 animate-bounce">🏆</span>
                  </h3>

                  {/* Winning hand description bubble with neon gold glow */}
                  <div className="mt-2 px-4 py-1.5 bg-amber-955/40 border border-amber-500/50 rounded-2xl max-w-[450px] animate-gold-glow flex items-center gap-2">
                    <span className="text-[10px] uppercase font-heavy tracking-widest text-amber-500 font-mono">Best Hand:</span>
                    <strong className="text-xs sm:text-sm text-yellow-300 font-black tracking-wide uppercase">{room.winnerResult.winningHandDescription}</strong>
                  </div>
                </div>

                {/* Showdown Showdown Cards Reveal Layout */}
                <div className="my-3 overflow-y-auto max-h-[140px] sm:max-h-[190px] px-1 sm:px-2 py-1 space-y-2 z-10 custom-scrollbar">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-2xl mx-auto">
                    {Object.entries(room.winnerResult.showdownCards).map(([playerName, cards]) => {
                      const isWinner = room.winnerResult?.winners.includes(playerName);
                      return (
                        <div 
                          key={playerName} 
                          className={`flex items-center justify-between p-2 rounded-xl transition-all duration-300 border ${
                            isWinner 
                              ? 'bg-amber-500/15 border-amber-500/50 shadow-md shadow-amber-950/20' 
                              : 'bg-slate-900/40 border-slate-800/80'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            {/* Crown / Avatar for name tag */}
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                              isWinner 
                                ? 'bg-amber-400 text-slate-950' 
                                : 'bg-slate-800 text-slate-400'
                            }`}>
                              {isWinner ? '👑' : playerName[0].toUpperCase()}
                            </div>
                            
                            <div className="text-left font-mono">
                              <span className={`text-xs block font-extrabold truncate max-w-[100px] sm:max-w-[120px] ${
                                isWinner ? 'text-amber-300' : 'text-slate-300'
                              }`}>
                                {playerName}
                              </span>
                              <span className="text-[9px] text-slate-500 uppercase font-black block">
                                {isWinner ? 'Winner' : 'Showdown'}
                              </span>
                            </div>
                          </div>

                          {/* 2 Revealed Hole Cards */}
                          <div className="flex gap-1">
                            {cards && cards.map((card, cI) => (
                              <PlayingCard key={cI} card={card} />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom layout: final board & countdown */}
                <div className="flex flex-col items-center bg-slate-950/60 p-2 sm:p-3 rounded-2xl border border-slate-900/60 z-10 shrink-0">
                  {/* Final community card board reference */}
                  {room.communityCards && room.communityCards.length > 0 && (
                    <div className="flex flex-col items-center gap-1.5 mb-2">
                      <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest font-mono">FINAL BOARD</span>
                      <div className="flex gap-1 justify-center scale-90 sm:scale-100">
                        {room.communityCards.map((card, cIdx) => (
                          <PlayingCard key={cIdx} card={card} />
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="text-[10px] text-slate-500 font-mono tracking-wider animate-pulse flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-ping"></span>
                    <span>NEXT HAND STARTING IN A FEW SECONDS...</span>
                  </div>
                </div>

              </div>
            )}

            {/* SEATED PLAYERS ORBITING */}
            {SEAT_COORDINATES.map((coords, sIdx) => {
              // Seat position mapped to logical player list (Standard ring wraps players)
              const player = players.find(p => p.position === sIdx);

              if (!player) {
                return (
                  <div
                    key={sIdx}
                    style={{ top: coords.top, left: coords.left }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-16 h-16 sm:w-20 sm:h-20 bg-slate-950/50 rounded-full border border-dashed border-slate-800 flex items-center justify-center text-[10px] text-slate-600 font-mono"
                  >
                    Empty
                  </div>
                );
              }

              const isActiveTurn = room.activePlayerIndex === player.position && room.gameStage !== 'lobby' && room.gameStage !== 'showdown';
              const isDisconnected = !player.isOnline;

              return (
                <div
                  key={sIdx}
                  style={{ top: coords.top, left: coords.left }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10 transition-all duration-300 scale-90 sm:scale-100"
                >
                  
                  {/* Timer Circular indicator overlay border */}
                  <div
                    className={`p-1 rounded-2xl transition-all duration-300 ${
                      isActiveTurn
                        ? 'bg-gradient-to-r from-emerald-500 via-yellow-400 to-amber-500 animate-pulse scale-105 shadow-[0_0_15px_rgba(234,179,8,0.4)]'
                        : isDisconnected
                        ? 'bg-rose-500/20 border border-rose-500/30'
                        : 'bg-slate-900 border border-slate-800'
                    }`}
                  >
                    <div className="w-18 h-18 sm:w-22 sm:h-22 bg-slate-900 rounded-xl p-2 flex flex-col justify-between items-center relative overflow-hidden text-center relative border border-slate-850">
                      
                      {/* Is Dealer / Blind indicator pins */}
                      <div className="absolute top-1 right-1 flex gap-0.5">
                        {player.isDealer && (
                          <span className="w-3.5 h-3.5 rounded-full bg-white text-[8px] font-black text-slate-900 border border-slate-350 flex items-center justify-center shadow">
                            D
                          </span>
                        )}
                        {player.isSmallBlind && (
                          <span className="w-3.5 h-3.5 rounded-full bg-indigo-600 text-[8px] font-black text-white flex items-center justify-center shadow">
                            SB
                          </span>
                        )}
                        {player.isBigBlind && (
                          <span className="w-3.5 h-3.5 rounded-full bg-amber-600 text-[8px] font-black text-white flex items-center justify-center shadow">
                            BB
                          </span>
                        )}
                      </div>

                      {/* Offline notification overlay */}
                      {isDisconnected && (
                        <div className="absolute inset-0 bg-slate-950/90 z-20 flex flex-col items-center justify-center text-[8px] text-rose-400 font-black p-1 leading-tighter">
                          <ShieldAlert className="w-4 h-4 text-rose-500 mb-0.5 animate-pulse" />
                          DISCONNECTED
                          <span className="text-[7px] text-slate-500 mt-0.5">60S WINDOW</span>
                        </div>
                      )}

                      {/* Seat Name */}
                      <div className="text-[10px] font-black text-white truncate max-w-[70px] mt-0.5 select-text leading-tight">
                        {player.username}
                        {player.id === userId && <span className="text-[8px] text-emerald-400 block font-normal">(Me)</span>}
                      </div>

                      {/* Seat Coins */}
                      <div className="text-[9px] font-extrabold text-amber-500 font-mono tracking-tighter mt-1 flex items-center justify-center gap-0.5">
                        🪙 {player.coins.toLocaleString()}
                      </div>

                      {/* Display hand action labels */}
                      {player.isFolded ? (
                        <div className="text-[8px] uppercase font-bold text-slate-600 tracking-wide mt-1 animate-pulse">FOLDED</div>
                      ) : player.isAllIn ? (
                        <div className="text-[8px] uppercase font-black text-rose-400 tracking-wider mt-1 animate-pulse bg-rose-500/10 px-1 py-0.5 rounded border border-rose-500/20">ALL-IN</div>
                      ) : player.currentBet > 0 ? (
                        <div className="text-[8px] text-emerald-400 font-black font-mono mt-1">
                          BET: {player.currentBet}
                        </div>
                      ) : (
                        <div className="text-[8px] text-slate-500 font-mono mt-1">Checked</div>
                      )}
                    </div>
                  </div>

                  {/* ACTIVE TIMER CLOCK RING */}
                  {isActiveTurn && room.turnTimer && (
                    <div className="mt-1.5 px-2 py-0.5 bg-yellow-500 text-slate-950 text-[9px] font-black rounded-md font-mono flex items-center gap-1 animate-bounce">
                      <span className="w-1.5 h-1.5 bg-slate-950 rounded-full animate-ping"></span>
                      {room.turnTimer.timeLeft}s LIMIT
                    </div>
                  )}

                  {/* MINI POCKET CARDS PREVIEW */}
                  {!player.isFolded && player.cards && player.cards.length > 0 && (
                    <div className="absolute top-[80px] sm:top-[98px] flex flex-col items-center gap-1.5 z-20">
                      <div className="flex gap-1">
                        {player.cards.map((card, cI) => {
                          const seatLeftNum = parseFloat(coords.left);
                          const seatTopNum = parseFloat(coords.top);
                          // Compute vector offsets from dealer top-center (50%, 15%) down to player seats.
                          const deltaX = 50 - seatLeftNum;
                          // Standardize vertical ratio adjustments for the widescreen layout proportions
                          const deltaY = (15 - seatTopNum) * 0.55;

                          const cardStyle = {
                            '--deal-tx': `${deltaX}cqw`,
                            '--deal-ty': `${deltaY}cqw`,
                            animationDelay: `${sIdx * 0.12 + cI * 0.22}s`,
                          } as React.CSSProperties;

                          return (
                            <div
                              key={cI}
                              className="animate-deal-card shrink-0"
                              style={cardStyle}
                            >
                              <PlayingCard card={card} faceDown={player.id !== userId && room.gameStage !== 'showdown'} />
                            </div>
                          );
                        })}
                      </div>
                      {player.id === userId && room.gameStage !== 'lobby' && equityInfo.totalEquity > 0 && (
                        <div className="bg-slate-900/95 border-2 border-emerald-500/80 text-[10px] text-emerald-400 font-extrabold px-2 py-0.5 rounded-full shadow-lg shadow-emerald-950/60 flex items-center gap-1 backdrop-blur-sm scale-90 sm:scale-100 transition-all duration-200">
                          <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse"></span>
                          <span>EQ: {equityInfo.totalEquity}%</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* DYNAMIC 3D FLOATING CASINO POKER CHIPS FOR ACTIVE BETS */}
                  {player.currentBet > 0 && (
                    <div className={`${getChipClassForSeat(sIdx)} z-30 flex items-center gap-1.5 bg-slate-950/95 border border-amber-400/50 px-2.5 py-1 rounded-full shadow-2xl shadow-black animate-scale-up font-mono`}>
                      <div className="relative w-4.5 h-4.5 shrink-0 flex items-center justify-center">
                        <div className="absolute top-[1.5px] left-[-2px] w-4 h-4 rounded-full bg-emerald-600 border border-white border-dashed text-[6px] text-white font-black flex items-center justify-center">
                          $
                        </div>
                        <div className="absolute top-0 left-[2px] w-4 h-4 rounded-full bg-amber-500 border border-white border-dashed text-[6px] text-slate-950 font-black flex items-center justify-center">
                          $
                        </div>
                      </div>
                      <span className="text-[10px] font-black text-amber-300 font-mono tracking-tight leading-none">
                        {player.currentBet.toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* GAME CONTROLS PANEL FOR SEATED USER */}
          <div className="w-full max-w-2xl mt-8 bg-slate-900 border border-slate-850 p-4 rounded-3xl shrink-0">
            {room.gameStage === 'lobby' ? (
              <div className="text-center py-4 flex flex-col items-center">
                <Users className="w-10 h-10 text-slate-600 mb-2 animate-bounce" />
                <h4 className="text-sm font-extrabold text-white">READY LOBBY SEATS</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-[400px]">
                  Invite players by sharing Room Code <strong className="text-emerald-400 font-mono">{room.roomCode}</strong>. Need at least 2 players to deal cards.
                </p>
                
                {isHost ? (
                  <button
                    onClick={handStartReady}
                    disabled={players.length < 2}
                    className="mt-4 px-6 py-3 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-slate-950 font-black text-xs rounded-xl shadow-lg transition transform hover:scale-105 disabled:opacity-40"
                  >
                    START POKER HAND
                  </button>
                ) : (
                  <div className="mt-4 p-2.5 bg-slate-950/60 border border-slate-850 text-[11px] text-slate-400 text-center font-mono rounded-xl">
                    ⏱️ Waiting for host to click "Start Game" when all players sit in...
                  </div>
                )}
              </div>
            ) : (
              <div>
                {/* Win Chance Probability Meter always shown during active rounds */}
                {myPlayer && !myPlayer.isFolded && equityInfo.totalEquity > 0 && (
                  <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4 mb-4 flex flex-col sm:flex-row items-center justify-between gap-3 animate-fade-in relative overflow-hidden backdrop-blur-md">
                    <div className="flex items-center gap-3 w-full sm:w-auto">
                      <div className="p-2 bg-emerald-500/10 rounded-xl text-emerald-400">
                        <Sparkles className="w-5 h-5 animate-pulse" />
                      </div>
                      <div className="text-left">
                        <h4 className="text-xs font-black text-white tracking-wider uppercase">Live Win Probability Analysis</h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Estimated pocket hand equity against <strong className="text-indigo-400 font-bold">{activeOpponentsCount} active opponent(s)</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 w-full sm:w-auto font-mono shrink-0">
                      <div className="flex-1 w-full sm:w-36 bg-slate-900 rounded-full h-3 relative overflow-hidden border border-slate-800/60">
                        <div 
                          className="h-full bg-gradient-to-r from-emerald-600 via-emerald-400 to-teal-400 rounded-full transition-all duration-700 ease-out" 
                          style={{ width: `${equityInfo.totalEquity}%` }}
                        />
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-black text-emerald-400 leading-none">
                          {equityInfo.totalEquity}%
                        </span>
                        <span className="text-[8px] text-slate-500 block uppercase font-bold tracking-wider -mt-0.5">Win Equity</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Active turn indicator banner for user */}
                {isMyTurn ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between border-b border-slate-800 pb-3 gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-ping"></span>
                        <h4 className="text-xs font-black text-emerald-400 tracking-wider">YOUR TURN TO BET OR RESPOND</h4>
                      </div>
                      
                      <div className="text-xs text-slate-400 font-mono">
                        Cost to Call/Match: <strong className="text-white font-mono">{matchCost.toLocaleString()}</strong> Coins
                      </div>
                    </div>

                    {/* ACTION TRIGGERS BUTTONS */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {/* FOLD BUTTON */}
                      <button
                        onClick={() => handleActionEmit('fold')}
                        className="py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition duration-200 shadow-lg shadow-rose-900/40 active:scale-95"
                      >
                        FOLD
                      </button>

                      {/* CHECK BUTTON (Only active if no bet matches are required) */}
                      <button
                        disabled={matchCost > 0}
                        onClick={() => handleActionEmit('check')}
                        className="py-2.5 bg-slate-600 hover:bg-slate-500 text-slate-100 rounded-xl text-xs font-black uppercase tracking-wider transition duration-200 shadow-lg active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        CHECK
                      </button>

                      {/* CALL BUTTON (Match incoming highest bet) */}
                      <button
                        disabled={matchCost <= 0 || (myPlayer && myPlayer.coins <= 0)}
                        onClick={() => handleActionEmit('call')}
                        className="py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white border-2 border-emerald-400 rounded-xl text-xs font-black uppercase tracking-wider transition duration-200 shadow-xl shadow-emerald-950/40 active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        CALL {matchCost > 0 && `(${Math.min(matchCost, myPlayer?.coins || 0)})`}
                      </button>

                      {/* RAISE TRIGGER ACTION */}
                      <button
                        disabled={myPlayer && myPlayer.coins <= matchCost}
                        onClick={() => handleActionEmit('raise', raiseVal)}
                        className="py-2.5 bg-amber-600 hover:bg-amber-500 text-slate-950 rounded-xl text-xs font-black uppercase tracking-wider transition duration-200 shadow-lg shadow-amber-900/40 active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        RAISE {raiseVal > 0 && `(${raiseVal})`}
                      </button>

                      {/* ALL-IN OPTION */}
                      <button
                        disabled={myPlayer && myPlayer.coins <= 0}
                        onClick={() => handleActionEmit('allin')}
                        className="py-2.5 bg-purple-700 hover:bg-purple-600 text-white rounded-xl text-xs font-black uppercase tracking-wider transition duration-200 shadow-lg shadow-purple-900/40 active:scale-95 disabled:opacity-30"
                      >
                        ALL-IN
                    </button>
                  </div>

                  {/* RAISE SLIDER & +/- DENOMINATORS BAR */}
                    {myPlayer && myPlayer.coins > matchCost && (
                      <div className="bg-slate-950 p-3 rounded-2xl border border-slate-850 gap-3 flex flex-col sm:flex-row items-center sm:justify-between">
                        <div className="flex items-center gap-3 w-full sm:flex-1">
                          <button
                            onClick={() => setRaiseVal(prev => Math.max(minRaise, prev - 100))}
                            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center font-bold font-mono text-sm"
                          >
                            -
                          </button>
                          
                          <input
                            type="range"
                            min={minRaise}
                            max={maxPossibleRaise}
                            step="50"
                            value={raiseVal}
                            onChange={e => setRaiseVal(Number(e.target.value))}
                            className="flex-1 accent-indigo-505"
                          />

                          <button
                            onClick={() => setRaiseVal(prev => Math.min(maxPossibleRaise, prev + 100))}
                            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center font-bold font-mono text-sm"
                          >
                            +
                          </button>
                        </div>

                        <div className="text-xs font-bold text-indigo-400 font-mono tracking-wide">
                          Total Bet amount: <span className="text-white font-black">{raiseVal.toLocaleString()}</span> Coins
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-4 text-slate-500 italic text-xs font-mono">
                    🍵 Waiting on {activePlayer ? activePlayer.username : 'other players'} to make their hand decisions...
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

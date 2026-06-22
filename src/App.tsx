import React, { useState, useEffect } from 'react';
import { io, Socket } from 'socket.io-client';
import { UserProfile, PokerRoomState } from './types';
import SpinWheel from './components/SpinWheel';
import LoanHub from './components/LoanHub';
import Matchmaker from './components/Matchmaker';
import GameTable from './components/GameTable';
import { Coins, LogOut, Landmark, Gamepad2, CoinsIcon, AlertTriangle, Sparkles, LogIn } from 'lucide-react';
import { SpeedInsights } from '@vercel/speed-insights/react';

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<PokerRoomState | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [appError, setAppError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Restore authenticated session state at startup
  useEffect(() => {
    const savedUserId = localStorage.getItem('poker_user_id');
    if (savedUserId) {
      fetch(`/api/user/profile/${savedUserId}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setUser(data.user);
            triggerToast('Welcome back to the Poker Table!');
          } else {
            localStorage.removeItem('poker_user_id');
          }
        })
        .catch(() => {
          console.warn('Backend server not responsive during initial boot profile handshake.');
        });
    }
  }, []);

  // Manage transient alert toaster
  const triggerToast = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const triggerError = (msg: string) => {
    setAppError(msg);
    setTimeout(() => setAppError(null), 5000);
  };

  // Safe logout / switch profile
  const handleLogout = () => {
    localStorage.removeItem('poker_user_id');
    setUser(null);
    setRoomCode(null);
    setRoomState(null);
    if (socket) {
      socket.disconnect();
      setSocket(null);
    }
    triggerToast('Logged out of wallet profile.');
  };

  // Successful Login callback handler
  const handleLoginSuccess = (profile: UserProfile) => {
    setUser(profile);
    localStorage.setItem('poker_user_id', profile.id);
    triggerToast(`Logged in successfully as ${profile.username}!`);
  };

  // Connect & Join Poker seat by room invitation
  const handleJoinRoom = (code: string) => {
    if (!user) return;

    // Disconnect old sockets if present
    if (socket) {
      socket.disconnect();
    }

    // Initialize simple client connection
    const newSocket = io();

    newSocket.on('connect', () => {
      newSocket.emit('joinRoom', {
        roomCode: code,
        userId: user.id,
        username: user.username
      });
    });

    newSocket.on('roomStateUpdate', (state: PokerRoomState) => {
      setRoomCode(code);
      setRoomState(state);
    });

    newSocket.on('error', (errText: string) => {
      triggerError(errText);
    });

    setSocket(newSocket);
  };

  // Back out of active table back to main dashboard cockpit
  const handleExitTable = () => {
    if (socket) {
      socket.disconnect();
      setSocket(null);
    }
    setRoomCode(null);
    setRoomState(null);
    
    // Sync latest client wallets from database after hand concludes
    if (user) {
      fetch(`/api/user/profile/${user.id}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setUser(data.user);
          }
        });
    }
    triggerToast('Withdrew from table to Lobby.');
  };

  // Spin Wheel reward callback updating user wallet data
  const handleSpinSuccess = (updatedUser: UserProfile, finalClaimed: number, repaymentDeducted: number) => {
    setUser(updatedUser);
    if (repaymentDeducted > 0) {
      triggerToast(`Claimed ${finalClaimed} Coins! ${repaymentDeducted} automatically paid off loan debt!`);
    } else {
      triggerToast(`Claimed ${finalClaimed} Coins free reward!`);
    }
  };

  // Economy loan updates
  const handleUpdateEconomyUser = (updatedProfile: UserProfile) => {
    setUser(updatedProfile);
  };

  // 1. ACTIVE SHOW SEATED IN POKER GAME
  if (roomCode && roomState && socket && user) {
    return (
      <>
        <GameTable
          room={roomState}
          userId={user.id}
          socket={socket}
          onExit={handleExitTable}
        />
        <SpeedInsights />
      </>
    );
  }

  // 2. MAIN COCKPIT LOBBY DASHBOARD
  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans select-none pb-12">
      
      {/* Toast Alert Panels */}
      {successToast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 bg-indigo-600 border border-indigo-400 text-white font-mono text-xs px-5 py-3 rounded-2xl shadow-2xl z-50 flex items-center gap-2 animate-scale-up">
          <Sparkles className="w-4 h-4 text-yellow-300 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {appError && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 bg-rose-600 border border-rose-400 text-white font-mono text-xs px-5 py-3 rounded-2xl shadow-2xl z-50 flex items-center gap-2 animate-shake">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{appError}</span>
        </div>
      )}

      {/* HEADER SECTION */}
      <header className="bg-slate-800/80 backdrop-blur-md border-b border-slate-700 sticky top-0 z-40 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="text-emerald-400 w-6 h-6" />
            <h1 className="text-lg font-black tracking-widest text-slate-100 italic">
              SUPER <span className="text-emerald-400 font-serif">POKER</span>
            </h1>
          </div>

          {user && (
            <div className="flex items-center gap-3.5">
              <div className="bg-slate-900 border border-slate-850 px-3.5 py-1.5 rounded-2xl flex items-center gap-2.5 shadow-inner">
                <Coins className="w-4 h-4 text-emerald-400" />
                <div className="text-left font-mono leading-none">
                  <div className="text-[9px] text-slate-500 font-bold uppercase tracking-tight">ACTIVE COINS</div>
                  <div className="text-xs font-black text-emerald-400 mt-0.5">{user.coins.toLocaleString()}</div>
                </div>
              </div>

              {user.loanAmount > 0 && (
                <div className="bg-slate-900 border border-rose-950/30 px-3.5 py-1.5 rounded-2xl flex items-center gap-2.5 shadow-inner hidden sm:flex">
                  <Landmark className="w-4 h-4 text-rose-400 animate-pulse" />
                  <div className="text-left font-mono leading-none">
                    <div className="text-[9px] text-slate-500 font-bold uppercase tracking-tight">DEBT OVED</div>
                    <div className="text-xs font-black text-rose-400 mt-0.5">{user.loanAmount.toLocaleString()}</div>
                  </div>
                </div>
              )}

              <button
                onClick={handleLogout}
                className="p-2.5 bg-slate-900 border border-slate-850 rounded-2xl text-slate-400 hover:text-rose-400 hover:border-rose-500/20 transition flex items-center gap-1.5 text-xs font-bold font-mono"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden md:inline">Exit</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* DASHBOARD GRID */}
      <main className="max-w-7xl mx-auto w-full px-4 mt-8 flex-1">
        {!user ? (
          <div className="py-12 flex items-center justify-center">
            <Matchmaker user={null} onLoginSuccess={handleLoginSuccess} onJoinRoom={handleJoinRoom} />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            
            {/* LOBBY MATCHMAKER COL (Center) */}
            <div className="lg:col-span-1 flex flex-col gap-6">
              <Matchmaker user={user} onLoginSuccess={handleLoginSuccess} onJoinRoom={handleJoinRoom} />
            </div>

            {/* FINANCIAL COIN WALLET & LOAN SYSTEM COL (Left/Right) */}
            <div className="lg:col-span-1">
              <LoanHub user={user} onUpdateUser={handleUpdateEconomyUser} />
            </div>

            {/* DAILY 12H LUCKY SPIN WHEEL */}
            <div className="lg:col-span-1">
              <SpinWheel user={user} onSpinSuccess={handleSpinSuccess} />
            </div>

          </div>
        )}
      </main>
      <SpeedInsights />
    </div>
  );
}

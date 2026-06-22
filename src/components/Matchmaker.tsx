import React, { useState } from 'react';
import { UserProfile } from '../types';
import { User, KeyRound, PlayCircle, Plus, Users, UserPlus, LogIn, Coins } from 'lucide-react';

interface MatchmakerProps {
  user: UserProfile | null;
  onLoginSuccess: (user: UserProfile) => void;
  onJoinRoom: (roomCode: string) => void;
}

export default function Matchmaker({ user, onLoginSuccess, onJoinRoom }: MatchmakerProps) {
  // Login/Signup States
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [guestName, setGuestName] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Matchmaking Lobby States
  const [joinCode, setJoinCode] = useState('');

  // Handle Guest instant join
  const handleGuestJoin = async () => {
    setError(null);
    try {
      const response = await fetch('/api/auth/guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customName: guestName.trim() || undefined })
      });
      const data = await response.json();
      if (data.success) {
        onLoginSuccess(data.user);
      }
    } catch (err) {
      setError('Connection failure. Could not login as Guest.');
    }
  };

  // Handle standard registration
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setError('Please fill in all credentials fields.');
      return;
    }
    setError(null);

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.message || 'Registration failed.');
      } else {
        onLoginSuccess(data.user);
      }
    } catch (err) {
      setError('Network connection failed.');
    }
  };

  // Handle standard login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setError('Please fill in coordinates fields.');
      return;
    }
    setError(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.message || 'Invalid username or credentials.');
      } else {
        onLoginSuccess(data.user);
      }
    } catch (err) {
      setError('Network connection failed.');
    }
  };

  // Create Lobby Room Code (6 digits)
  const handleCreateLobby = () => {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    onJoinRoom(code);
  };

  // Join Existing Lobby
  const handleJoinLobby = (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim();
    if (code.length !== 6 || isNaN(Number(code))) {
      setError('Invitation Room Code must be exactly 6 numeric digits.');
      return;
    }
    onJoinRoom(code);
  };

  // 1. NOT AUTHENTICATED
  if (!user) {
    return (
      <div className="bg-slate-800/80 backdrop-blur-md border border-slate-700 rounded-3xl p-8 shadow-2xl text-slate-100 max-w-md w-full mx-auto">
        <div className="text-center mb-8">
          <div className="inline-flex p-3 bg-emerald-500/10 rounded-2xl text-emerald-400 mb-3 animate-pulse">
            <Users className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black tracking-tight bg-gradient-to-r from-slate-150 to-indigo-300 bg-clip-text text-transparent">
            Texas Hold'em Table Lobby
          </h1>
          <p className="text-xs text-slate-400 mt-1 max-w-[260px] mx-auto">
            Host private tables with friends or join instant real-time rooms.
          </p>
        </div>

        {/* Guest credentials */}
        <div className="bg-slate-900/60 border border-slate-750 p-5 rounded-2xl mb-6">
          <h3 className="text-xs font-bold text-slate-300 tracking-wider uppercase mb-3 text-center">
            ⚡ Quick Guest Mode
          </h3>
          <div className="space-y-3">
            <input
              type="text"
              placeholder="Enter your screen name (optional)"
              value={guestName}
              onChange={e => setGuestName(e.target.value)}
              maxLength={15}
              className="w-full bg-slate-950 border border-slate-700/60 rounded-xl px-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
            />
            <button
              onClick={handleGuestJoin}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 transition-transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2"
            >
              <PlayCircle className="w-4 h-4" />
              INSTANT JOIN (GUEST)
            </button>
          </div>
        </div>

        {/* Separator */}
        <div className="relative flex py-2 items-center mb-6">
          <div className="flex-grow border-t border-slate-700"></div>
          <span className="flex-shrink mx-4 text-[10px] text-slate-400 font-bold font-mono uppercase">OR AUTHENTICATE</span>
          <div className="flex-grow border-t border-slate-700"></div>
        </div>

        {/* Registered Credentials form */}
        <form onSubmit={isRegisterMode ? handleRegister : handleLogin} className="space-y-4">
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 font-mono">Username</label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
                <User className="w-4 h-4" />
              </span>
              <input
                type="text"
                placeholder="Screen name..."
                value={username}
                onChange={e => setUsername(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700/60 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 font-mono">Password</label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
                <KeyRound className="w-4 h-4" />
              </span>
              <input
                type="password"
                placeholder="••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700/60 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl border border-indigo-500/30 shadow-lg shadow-indigo-500/20 transition flex items-center justify-center gap-2"
          >
            {isRegisterMode ? <UserPlus className="w-4 h-4 text-emerald-400 animate-pulse" /> : <LogIn className="w-4 h-4 text-amber-300" />}
            {isRegisterMode ? 'REGISTER NEW ACCOUNT (+15k Bonus)' : 'SIGN IN TO WALLET'}
          </button>
        </form>

        {/* Toggle Mode */}
        <div className="text-center mt-5 text-xs">
          <button
            onClick={() => setIsRegisterMode(!isRegisterMode)}
            className="text-indigo-400 hover:underline font-semibold"
          >
            {isRegisterMode ? 'Already have an account? Sign In' : 'Need permanent coins? Sign Up (+15,000 Coins)'}
          </button>
        </div>

        {error && (
          <div className="mt-5 p-3 bg-rose-500/10 border border-rose-505/20 text-rose-300 text-xs rounded-xl text-center font-mono animate-shake">
            ⚠️ {error}
          </div>
        )}
      </div>
    );
  }

  // 2. AUTHENTICATED - SHOW MATCHMAKING OPTIONS
  return (
    <div className="bg-slate-800/80 backdrop-blur-md border border-slate-700 rounded-3xl p-8 shadow-2xl text-slate-100 max-w-md w-full mx-auto">
      <div className="text-center mb-8">
        <h2 className="text-2xl font-black tracking-tight text-white mb-2">Find a Poker Table</h2>
        <p className="text-xs text-slate-400">Select or enter a room to join the multi-player poker tables.</p>
      </div>

      <div className="space-y-6">
        {/* Create new table */}
        <div className="bg-slate-900/60 p-5 rounded-2xl border border-slate-755 hover:border-indigo-500/30 transition flex flex-col items-center">
          <Plus className="w-8 h-8 text-indigo-400 mb-2" />
          <h3 className="text-sm font-bold text-slate-200 mb-1">Create Private Poker Table</h3>
          <p className="text-xs text-slate-500 text-center mb-4">Start as host, manage dealer blinds, and generate room codes for your friends.</p>
          <button
            onClick={handleCreateLobby}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-indigo-500/20 transition-all duration-200 hover:scale-[1.03]"
          >
            CREATE NEW TABLE
          </button>
        </div>

        <div className="relative flex py-2 items-center">
          <div className="flex-grow border-t border-slate-700"></div>
          <span className="flex-shrink mx-4 text-[10px] text-slate-400 font-bold font-mono">OR</span>
          <div className="flex-grow border-t border-slate-700"></div>
        </div>

        {/* Join existing table */}
        <form onSubmit={handleJoinLobby} className="bg-slate-900/60 p-5 rounded-2xl border border-slate-755 focus-within:border-emerald-500/30 transition">
          <div className="flex flex-col items-center mb-4">
            <Users className="w-8 h-8 text-emerald-400 mb-2" />
            <h3 className="text-sm font-bold text-slate-200 mb-1">Join Existing Table</h3>
            <p className="text-xs text-slate-500 text-center">Type in the 6-digit room code shared with you by the host.</p>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="_ _ _ _ _ _"
              value={joinCode}
              onChange={e => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-center text-lg font-black font-mono tracking-[0.25em] text-emerald-400 placeholder-slate-700 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="px-6 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-900/40 border border-emerald-400/30 transition-all duration-200"
            >
              JOIN
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="mt-5 p-3 bg-rose-500/10 border border-rose-505/20 text-rose-300 text-xs rounded-xl text-center font-mono">
          ⚠️ {error}
        </div>
      )}
    </div>
  );
}

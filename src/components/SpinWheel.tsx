import React, { useState, useEffect } from 'react';
import { UserProfile } from '../types';
import { Coins, Loader2, Sparkles } from 'lucide-react';

interface SpinWheelProps {
  user: UserProfile;
  onSpinSuccess: (updatedUser: UserProfile, finalClaimed: number, repaymentDeducted: number) => void;
}

const REWARDS = [1000, 5000, 2000, 4000, 1500, 6000, 3000, 2500];
const WHEEL_COLORS = [
  'from-red-650 to-red-600 text-white',           // 1000 (Red)
  'from-zinc-900 to-neutral-850 text-amber-100',  // 5000 (Black)
  'from-red-650 to-red-500 text-white',           // 2000 (Red)
  'from-neutral-950 to-zinc-900 text-amber-100',  // 4000 (Black)
  'from-red-650 to-red-650 text-white',           // 1500 (Red)
  'from-emerald-700 to-emerald-600 text-white',   // 6000 (Green Jackpot)
  'from-red-650 to-red-550 text-white',           // 3000 (Red)
  'from-zinc-900 to-neutral-800 text-amber-100'   // 2500 (Black)
];

export default function SpinWheel({ user, onSpinSuccess }: SpinWheelProps) {
  const [spinning, setSpinning] = useState(false);
  const [cooldown, setCooldown] = useState<string | null>(null);
  const [spinDeg, setSpinDeg] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Check and update cooldown clock
  useEffect(() => {
    const calcCooldown = () => {
      if (!user.lastSpinTime) {
        setCooldown(null);
        return;
      }
      const last = new Date(user.lastSpinTime);
      const next = new Date(last.getTime() + 12 * 60 * 60 * 1000);
      const diffMs = next.getTime() - Date.now();

      if (diffMs <= 0) {
        setCooldown(null);
      } else {
        const hours = Math.floor(diffMs / (1000 * 60 * 60));
        const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
        const secs = Math.floor((diffMs % (1000 * 60)) / 1000);
        setCooldown(`${hours}h ${mins}m ${secs}s`);
      }
    };

    calcCooldown();
    const timer = setInterval(calcCooldown, 1000);
    return () => clearInterval(timer);
  }, [user.lastSpinTime]);

  const handleSpin = async () => {
    if (spinning || cooldown || loading) return;

    setLoading(true);
    setMessage(null);

    try {
      const response = await fetch('/api/user/spin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id })
      });
      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || 'Unable to spin at this moment.');
        setLoading(false);
        return;
      }

      const rewardAmount = data.reward;
      const index = REWARDS.indexOf(rewardAmount);
      // Index of the prize to sit on top (pointing to the indicator)
      // Standard wheel has 8 slices. Slices are 360 / 8 = 45 degrees.
      // Offset rotates backwards to land on index.
      const segmentAngle = 360 / REWARDS.length;
      const targetDeg = 360 * 5 - index * segmentAngle; // Spin 5 full rounds then land on index

      setSpinDeg(targetDeg);
      setSpinning(true);

      // Wait for wheel animation to finish (4 seconds)
      setTimeout(() => {
        setSpinning(false);
        setLoading(false);
        onSpinSuccess(data.user, data.finalClaimed, data.repaymentDeducted);

        if (data.repaymentDeducted > 0) {
          setMessage(
            `✨ Landed on ${rewardAmount} Coins! ${data.repaymentDeducted} coins (25%) were auto-deducted to pay down your loan. You received ${data.finalClaimed} coins.`
          );
        } else {
          setMessage(`🎉 Landed on ${rewardAmount} Coins! Added to your wallet.`);
        }
      }, 4100);

    } catch (err) {
      console.error(err);
      setMessage('Network error. Unable to spin wheel.');
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-800/80 backdrop-blur-md border border-slate-700 rounded-3xl p-6 shadow-2xl text-slate-100 flex flex-col items-center">
      <div className="flex items-center gap-3 mb-6">
        <Sparkles className="text-amber-400 w-6 h-6 animate-pulse" />
        <h2 className="text-xl font-bold tracking-tight">12h Lucky Spin Wheel</h2>
      </div>

      {/* Premium Casino-style Roulette Wheel Container */}
      <div className="relative w-80 h-80 mb-8 p-4 bg-gradient-to-br from-amber-950 via-amber-800 to-amber-950 rounded-full shadow-[0_20px_50px_rgba(0,0,0,0.8)] border-4 border-amber-900 ring-4 ring-amber-400/20 flex items-center justify-center">
        
        {/* Ivory Roulette Ball Bouncing Above Needle Pointer */}
        <div className="absolute top-1 left-1/2 -translate-x-1/2 -mt-4 z-30 flex flex-col items-center pointer-events-none">
          {/* Glowing Ivory Ball */}
          <div className="w-4 h-4 rounded-full bg-gradient-to-br from-white via-stone-100 to-stone-300 border border-stone-400 shadow-[0_4px_10px_rgba(255,255,255,0.4)] animate-bounce" style={{ animationDuration: '1.4s' }}></div>
          {/* Classic Pointer Needle */}
          <div className="w-0 h-0 border-l-[10px] border-l-transparent border-r-[10px] border-r-transparent border-t-[18px] border-t-amber-400 filter drop-shadow"></div>
        </div>

        {/* Outer Gold Embedded Track with Pocket Divider Brass Studs */}
        <div className="absolute inset-3 rounded-full border-2 border-amber-400/40 pointer-events-none z-25"></div>
        {Array.from({ length: 8 }).map((_, sIdx) => {
          const rot = sIdx * 45;
          return (
            <div
              key={`stud-${sIdx}`}
              style={{
                transform: `rotate(${rot}deg) translateY(-134px) translateX(-50%)`,
              }}
              className="absolute top-1/2 left-1/2 w-2 h-2 rounded-full bg-gradient-to-r from-amber-300 via-yellow-100 to-amber-500 border border-amber-200/55 shadow-[0_1px_4px_rgba(0,0,0,0.6)] z-25"
            />
          );
        })}

        {/* The Rotatable Wheel Structure */}
        <div
          style={{
            transform: `rotate(${spinDeg}deg)`,
            transition: spinning ? 'transform 4.5s cubic-bezier(0.2, 1, 0.3, 1)' : 'none'
          }}
          className="w-full h-full rounded-full relative overflow-hidden bg-slate-950 border border-amber-500/20 shadow-2xl"
        >
          {/* Alternate Slices */}
          {REWARDS.map((reward, idx) => {
            const rot = idx * 45;
            return (
              <div
                key={idx}
                style={{
                  transform: `rotate(${rot}deg) skewY(-45deg)`,
                  transformOrigin: '50% 50%'
                }}
                className={`absolute top-0 right-0 w-1/2 h-1/2 origin-bottom-left flex items-center justify-center bg-gradient-to-br ${WHEEL_COLORS[idx]}`}
              >
                {/* Content - rotating reward label vertically straight inside skewed pocket */}
                <div
                  style={{
                    transform: `skewY(45deg) rotate(22.5deg) translate(22px, -22px)`
                  }}
                  className="font-black text-xs font-mono flex flex-col items-center select-none tracking-wider drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                >
                  <Coins className="w-3.5 h-3.5 mb-1 text-amber-200" />
                  <span>{reward}</span>
                </div>
              </div>
            );
          })}

          {/* Golden Pocket Dividers / Radial Lines between sectors */}
          {Array.from({ length: 8 }).map((_, rIdx) => {
            const rot = rIdx * 45;
            return (
              <div
                key={`divider-${rIdx}`}
                style={{ transform: `rotate(${rot}deg) translateX(-50%)` }}
                className="absolute bottom-1/2 left-1/2 w-[1.5px] h-1/2 bg-gradient-to-t from-amber-400/90 via-amber-300/45 to-transparent origin-bottom pointer-events-none z-10"
              />
            );
          })}

          {/* Outer Ring boundary overlay for pockets */}
          <div className="absolute inset-7 rounded-full border border-amber-400/10 pointer-events-none z-15"></div>

          {/* Central Luxury Gold & Silver Turret / Cone Spindle */}
          <div className="absolute inset-0 w-24 h-24 m-auto rounded-full bg-gradient-to-br from-amber-800 via-amber-400 to-amber-950 border-2 border-amber-300/80 shadow-[0_4px_15px_rgba(0,0,0,0.8)] z-15 flex items-center justify-center">
            {/* Concentric chrome spindle track ring */}
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-stone-400 via-stone-200 to-stone-500 border border-amber-300/40 shadow-inner relative flex items-center justify-center">
              
              {/* Roulette center spindle cross-handles */}
              <div className="absolute w-2 h-11 bg-gradient-to-b from-amber-200 via-amber-400 to-amber-700 rounded-full shadow-md"></div>
              <div className="absolute h-2 w-11 bg-gradient-to-r from-amber-200 via-amber-400 to-amber-700 rounded-full shadow-md"></div>
              
              {/* Inner golden centerpiece cap with spinning target light */}
              <div className="absolute w-5 h-5 rounded-full bg-gradient-to-b from-yellow-100 to-amber-600 border border-amber-300 shadow flex items-center justify-center z-20">
                <div className="w-1.5 h-1.5 bg-yellow-100 rounded-full animate-ping"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Button Controls */}
      {cooldown ? (
        <div className="text-center">
          <button
            disabled
            className="px-6 py-3 bg-slate-900/60 text-slate-500 font-bold rounded-xl cursor-not-allowed border border-slate-800 w-64 text-sm"
          >
            Cooldown Active
          </button>
          <p className="text-xs text-slate-400 mt-2 font-mono">Available in: {cooldown}</p>
        </div>
      ) : (
        <button
          onClick={handleSpin}
          disabled={spinning || loading}
          className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm rounded-xl shadow-lg shadow-amber-500/20 transition-all duration-200 hover:scale-[1.03] active:scale-95 flex items-center justify-center gap-2 w-64 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Spinning Wheel...
            </>
          ) : (
            'SPIN TO CLAIM REWARD'
          )}
        </button>
      )}

      {/* Action Messages */}
      {message && (
        <div className="mt-5 p-3.5 bg-slate-900/60 border border-slate-755 rounded-xl text-center text-xs text-amber-200 max-w-xs leading-relaxed animate-fade-in">
          {message}
        </div>
      )}
    </div>
  );
}

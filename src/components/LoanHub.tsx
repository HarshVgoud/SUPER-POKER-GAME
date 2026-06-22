import React, { useState } from 'react';
import { UserProfile } from '../types';
import { Coins, HelpCircle, Landmark, Wallet, PlusCircle, CheckCircle, AlertTriangle } from 'lucide-react';

interface LoanHubProps {
  user: UserProfile;
  onUpdateUser: (updatedUser: UserProfile) => void;
}

export default function LoanHub({ user, onUpdateUser }: LoanHubProps) {
  const [borrowAmt, setBorrowAmt] = useState('1000');
  const [repayAmt, setRepayAmt] = useState('');
  const [feedback, setFeedback] = useState<{ success: boolean; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const currentLoan = user.loanAmount;
  const maxBorrowable = 10000 - currentLoan;

  const handleBorrow = async (amount: number) => {
    if (amount <= 0 || amount > maxBorrowable) {
      setFeedback({ success: false, text: `You can only borrow up to an additional ${maxBorrowable} coins.` });
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      const response = await fetch('/api/user/loan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, amount })
      });
      const data = await response.json();

      if (!response.ok) {
        setFeedback({ success: false, text: data.message || 'Loan request rejected.' });
      } else {
        setFeedback({ success: true, text: data.message });
        onUpdateUser(data.user);
      }
    } catch (err) {
      console.error(err);
      setFeedback({ success: false, text: 'Network error processing loan request.' });
    } finally {
      setLoading(false);
    }
  };

  const handleRepay = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(repayAmt);
    if (isNaN(amount) || amount <= 0) {
      setFeedback({ success: false, text: 'Please enter a valid amount' });
      return;
    }

    if (amount > user.coins) {
      setFeedback({ success: false, text: 'Insufficient wallet coins to cover this repayment.' });
      return;
    }

    if (currentLoan <= 0) {
      setFeedback({ success: false, text: 'You do not have any active loans to repay!' });
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      const response = await fetch('/api/user/repay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, amount })
      });
      const data = await response.json();

      if (!response.ok) {
        setFeedback({ success: false, text: data.message || 'Repayment failed.' });
      } else {
        setFeedback({ success: true, text: data.message });
        setRepayAmt('');
        onUpdateUser(data.user);
      }
    } catch (err) {
      console.error(err);
      setFeedback({ success: false, text: 'Network connection failed.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-800/80 backdrop-blur-md border border-slate-700 rounded-3xl p-6 shadow-2xl text-slate-100 max-w-xl w-full">
      <div className="flex items-center gap-3 mb-6 border-b border-slate-700 pb-4">
        <Landmark className="text-emerald-400 w-6 h-6" />
        <h2 className="text-xl font-bold tracking-tight">Financial Wallet & Loan Hub</h2>
      </div>

      {/* Balance Cards Display */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <div className="bg-slate-900/60 border border-slate-755 p-4 rounded-xl flex items-center justify-between shadow-inner">
          <div>
            <p className="text-xs text-slate-400 font-mono">WALLET BALANCE</p>
            <h3 className="text-2xl font-black text-emerald-400 font-mono mt-1 flex items-center gap-1.5 animate-pulse">
              {user.coins.toLocaleString()}
              <span className="text-xs font-normal text-slate-400">Coins</span>
            </h3>
          </div>
          <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900/60 border border-slate-755 p-4 rounded-xl flex items-center justify-between shadow-inner">
          <div>
            <p className="text-xs text-slate-400 font-mono">OUTSTANDING DEBT</p>
            <h3 className="text-2xl font-black text-rose-400 font-mono mt-1 flex items-center gap-1.5">
              {currentLoan.toLocaleString()}
              <span className="text-xs font-normal text-slate-400">Coins</span>
            </h3>
          </div>
          <div className={`p-3 rounded-xl ${currentLoan > 0 ? 'bg-rose-500/10 text-rose-400' : 'bg-slate-850 text-slate-500'}`}>
            <Coins className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Loan Borrow Systems */}
      <div className="mb-6 bg-slate-900/60 border border-slate-755 p-4 rounded-xl">
        <h4 className="text-sm font-black text-slate-200 mb-2 flex items-center gap-1.5 uppercase tracking-wide">
          <PlusCircle className="w-4 h-4 text-emerald-400" />
          Instant Coin Loans
        </h4>
        <p className="text-xs text-slate-400 leading-relaxed mb-4">
          Need a quick recharge to bet? Borrow on credit. All loans incur a micro-interest fee of <strong className="text-amber-400">10%</strong>. Total borrowed debt may not exceed <strong className="text-slate-200">10,000 coins</strong>.
        </p>

        {maxBorrowable <= 0 ? (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs p-3 rounded-lg flex items-center gap-2 mb-2 font-mono">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            You've hit your maximum borrowing limit (10,000). Repay to unlock again.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {[1000, 2000, 5000].map(amount => (
              <button
                key={amount}
                disabled={loading || amount > maxBorrowable}
                onClick={() => handleBorrow(amount)}
                className="flex-1 min-w-[90px] py-2.5 px-3 bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-black rounded-xl border border-amber-500/30 transition-all duration-200 shadow-md shadow-amber-900/40 disabled:opacity-30 disabled:hover:bg-amber-600 disabled:hover:text-slate-950 flex flex-col items-center gap-1 font-mono hover:scale-[1.03]"
              >
                <span>+{amount.toLocaleString()}</span>
                <span className="text-[10px] text-amber-950/80 font-bold">Repay: {(amount * 1.1).toLocaleString()}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Loan Repayment Area */}
      {currentLoan > 0 && (
        <form onSubmit={handleRepay} className="bg-slate-900/60 border border-slate-755 p-4 rounded-xl mb-6">
          <h4 className="text-sm font-bold text-slate-200 mb-2">Manual Loan Repay</h4>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="number"
                placeholder="Repayment amount..."
                value={repayAmt}
                onChange={e => setRepayAmt(e.target.value)}
                min="1"
                max={Math.min(user.coins, currentLoan)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => setRepayAmt(String(Math.min(user.coins, currentLoan)))}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] bg-slate-800 hover:bg-slate-700 px-2 py-0.5 rounded font-bold font-mono text-slate-400"
              >
                MAX
              </button>
            </div>
            <button
              type="submit"
              disabled={loading || !repayAmt}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold rounded-lg text-xs shadow-md shadow-indigo-500/20 transition disabled:opacity-50"
            >
              PAY DEBT
            </button>
          </div>
        </form>
      )}

      {/* Rules Notice */}
      <div className="text-[11px] text-slate-500 flex items-start gap-2 bg-slate-950/40 p-3 rounded-lg leading-relaxed font-mono">
        <HelpCircle className="w-3.5 h-3.5 mt-0.5 text-indigo-400 shrink-0" />
        <div>
          <span className="text-slate-400 font-semibold">Repayment Policy:</span> 
          {' '}Outstanding loans are automatically serviced from future incoming assets:
          <span className="text-amber-400/80"> 25% automatic recovery on Daily Spins</span> and 
          <span className="text-emerald-400/80"> 20% auto-deduction on Poker showdown winnings</span>. Good luck at the tables!
        </div>
      </div>

      {feedback && (
        <div
          className={`mt-4 p-3 rounded-lg border text-center text-xs font-mono flex items-center justify-center gap-2 ${
            feedback.success
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
          }`}
        >
          {feedback.success ? <CheckCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {feedback.text}
        </div>
      )}
    </div>
  );
}

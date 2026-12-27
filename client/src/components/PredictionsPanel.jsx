import React, { useState } from 'react';
import { Lock, CheckCircle2, AlertCircle, Trophy } from 'lucide-react';
import { apiRequest } from '../api';

const BUCKETS = [
  { id: '0-5', label: '0–5', desc: 'Quiet' },
  { id: '6-10', label: '6–10', desc: 'Steady' },
  { id: '11+', label: '11+', desc: 'Big' },
];

export default function PredictionsPanel({
  matchId,
  scorecard,
  user,
  leaderboard,
  myPredictions,
  onPredictionSaved,
  onRequireAuth,
}) {
  const currentInnings = scorecard?.currentInnings || 1;
  const defaultNextOver = scorecard
    ? Math.min(
        scorecard.maxOvers,
        scorecard.ballInOver > 0 || scorecard.legalBalls > 0
          ? scorecard.currentOver + 1
          : scorecard.currentOver
      )
    : 2;

  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState(null);

  const alreadyPredicted = myPredictions.find(
    (p) => p.innings === currentInnings && p.over === defaultNextOver
  );

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setStatus(null);
    try {
      await apiRequest(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        body: JSON.stringify({
          innings: currentInnings,
          over: defaultNextOver,
          bucket: selectedBucket,
        }),
      });
      setStatus({ type: 'success', text: `Locked "${selectedBucket}" for Over ${defaultNextOver}!` });
      onPredictionSaved();
    } catch (err) {
      setStatus({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-label="Over predictions and leaderboard"
      className="rounded-3xl bg-[#0D1530] text-white p-5 sm:p-6 shadow-xl shadow-slate-900/15 space-y-4"
    >
      <div>
        <h3 className="text-lg font-extrabold tracking-tight">Call the next over</h3>
        <p className="text-xs text-slate-300 mt-1">
          Over {defaultNextOver}. Nail it for <strong className="text-[#FACC15]">10 points</strong>, get close for 3.
        </p>
      </div>

      {alreadyPredicted ? (
        <div className="flex items-center gap-2.5 rounded-2xl bg-white/10 border border-white/15 p-3.5 text-xs text-white">
          <Lock className="h-4 w-4 text-[#FACC15] shrink-0" />
          <span>
            Locked for Over {defaultNextOver}:{' '}
            <strong className="text-[#FACC15]">{alreadyPredicted.bucket} runs</strong>
          </span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {BUCKETS.map((b) => {
              const active = selectedBucket === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBucket(b.id)}
                  className={`rounded-2xl py-3 px-2 text-center transition focus:outline-none focus:ring-2 focus:ring-[#FACC15] ${
                    active
                      ? 'bg-[#FACC15] text-[#0D1530] shadow-md'
                      : 'bg-white/10 text-white hover:bg-white/15 border border-white/10'
                  }`}
                >
                  <div className="text-sm font-black">{b.label}</div>
                  <div
                    className={`text-[10px] font-semibold mt-0.5 ${
                      active ? 'text-[#0D1530]/75' : 'text-slate-300'
                    }`}
                  >
                    {b.desc}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-[#FACC15] hover:bg-[#FDE047] disabled:opacity-60 text-[#0D1530] font-extrabold text-xs py-3 transition shadow-sm"
          >
            {user
              ? submitting
                ? 'Locking it in…'
                : `Lock in ${selectedBucket}`
              : 'Sign in to lock it in'}
          </button>
        </form>
      )}

      {status && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl p-2.5 text-xs ${
            status.type === 'success'
              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
              : 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
          }`}
        >
          {status.type === 'success' ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      <div className="pt-2 border-t border-white/10">
        {leaderboard.length === 0 ? (
          <p className="text-[11px] text-slate-400 text-center">
            The leaderboard is empty. Claim the top spot.
          </p>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300 mb-2">
              <Trophy className="h-3.5 w-3.5 text-[#FACC15]" />
              <span>Live Leaderboard</span>
            </div>
            <ul className="space-y-1.5 max-h-36 overflow-y-auto">
              {leaderboard.slice(0, 6).map((entry, idx) => (
                <li
                  key={entry.userId}
                  className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-slate-400 w-4 tabular-nums">{idx + 1}</span>
                    <span className="text-white truncate">{entry.name}</span>
                  </div>
                  <span className="font-extrabold text-[#FACC15] tabular-nums shrink-0">
                    {entry.points} pts
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

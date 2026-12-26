import React, { useState } from 'react';
import { Target, Trophy, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiRequest } from '../api';

const BUCKETS = [
  { id: '0-5', label: '0–5 Runs', desc: 'Quiet over' },
  { id: '6-10', label: '6–10 Runs', desc: 'Steady over' },
  { id: '11+', label: '11+ Runs', desc: 'Big over' },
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
  // Next over that hasn't started yet is always currentOver + 1 if currentOver has bowled >= 1 ball
  const defaultNextOver = scorecard
    ? Math.min(scorecard.maxOvers, scorecard.ballInOver > 0 || scorecard.legalBalls > 0 ? scorecard.currentOver + 1 : scorecard.currentOver)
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
      setStatus({ type: 'success', text: `Locked in "${selectedBucket}" for Over ${defaultNextOver}!` });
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
      className="rounded-2xl border border-slate-800/90 bg-slate-900/80 overflow-hidden flex flex-col"
    >
      <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-amber-400" />
          <h3 className="text-sm font-semibold text-slate-100">Predict Next Over</h3>
        </div>
        <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
          Inn {currentInnings} · Ov {defaultNextOver}
        </span>
      </div>

      <div className="p-4 space-y-4">
        <p className="text-[11px] text-slate-400">
          Pick the runs bucket before Over {defaultNextOver} starts.{' '}
          <span className="text-emerald-300 font-medium">10 pts</span> exact ·{' '}
          <span className="text-sky-300 font-medium">3 pts</span> adjacent.
        </p>

        {alreadyPredicted ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Prediction locked for Over {defaultNextOver}:{' '}
              <strong className="text-white">{alreadyPredicted.bucket} runs</strong>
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
                    className={`rounded-xl border p-2.5 text-center transition focus:outline-none focus:ring-2 focus:ring-amber-400/60 ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-white'
                        : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-xs font-bold">{b.id}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{b.desc}</div>
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs py-2.5 transition focus:outline-none focus:ring-2 focus:ring-amber-300"
            >
              {user
                ? submitting
                  ? 'Locking prediction…'
                  : `Lock Prediction (${selectedBucket})`
                : 'Sign in to Predict'}
            </button>
          </form>
        )}

        {status && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-lg p-2.5 text-xs ${
              status.type === 'success'
                ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-200 border border-rose-500/30'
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

        {/* Live Leaderboard */}
        <div className="pt-3 border-t border-slate-800/80">
          <div className="flex items-center gap-1.5 mb-2.5">
            <Trophy className="h-3.5 w-3.5 text-yellow-400" />
            <h4 className="text-xs font-semibold text-slate-200">Live Leaderboard</h4>
          </div>
          {leaderboard.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-3">
              No predictions yet — be the first on the board!
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-44 overflow-y-auto">
              {leaderboard.slice(0, 10).map((entry, idx) => (
                <li
                  key={entry.userId}
                  className="flex items-center justify-between rounded-lg bg-slate-950/60 border border-slate-800/70 px-3 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-slate-400 w-4 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="text-slate-200 truncate">{entry.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-slate-500">
                      {entry.exactHits}✓ {entry.nearHits}~
                    </span>
                    <span className="font-bold text-amber-300 tabular-nums">
                      {entry.points} pts
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

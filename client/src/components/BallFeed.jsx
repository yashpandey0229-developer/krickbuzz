import React from 'react';
import { Radio } from 'lucide-react';

function badgeInfo(ball) {
  if (ball.isWicket) return { label: 'W', cls: 'bg-rose-600 text-white' };
  if (ball.extraType === 'WD') return { label: 'WD', cls: 'bg-amber-500/20 text-amber-300 border border-amber-400/40' };
  if (ball.extraType === 'NB') return { label: 'NB', cls: 'bg-amber-500/20 text-amber-300 border border-amber-400/40' };
  if (ball.runs === 6) return { label: '6', cls: 'bg-emerald-500 text-slate-950' };
  if (ball.runs === 4) return { label: '4', cls: 'bg-sky-500 text-slate-950' };
  return { label: String(ball.runs), cls: 'bg-slate-800 text-slate-200 border border-slate-700' };
}

export default function BallFeed({ balls }) {
  const ordered = [...balls].reverse().slice(0, 40);

  return (
    <section
      aria-label="Ball-by-ball commentary feed"
      className="rounded-2xl border border-slate-800/90 bg-slate-900/80 flex flex-col max-h-[540px]"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-slate-100">Ball-by-Ball Commentary</h3>
        </div>
        <span className="text-[11px] text-slate-400 tabular-nums">{balls.length} deliveries</span>
      </div>

      <div className="overflow-y-auto divide-y divide-slate-800/60 flex-1" role="log" aria-live="polite">
        {ordered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Waiting for the first delivery to be bowled…
          </div>
        ) : (
          ordered.map((ball) => {
            const badge = badgeInfo(ball);
            return (
              <article
                key={ball.seq}
                className="flex items-start gap-3 px-4 py-3 hover:bg-slate-800/35 transition animate-ball-in"
              >
                <div className="flex flex-col items-center gap-1 shrink-0 w-11">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                    {ball.overLabel}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <p className="text-xs font-semibold text-slate-200 truncate">
                      {ball.bowler} to {ball.batter}
                    </p>
                    <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                      #{ball.seq}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                    {ball.commentary || 'Generating AI commentary…'}
                  </p>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}

import React, { useState } from 'react';

function ballBadge(ball) {
  if (ball.isWicket) return { label: 'W', title: 'WICKET!', cls: 'bg-[#DC2626] text-white' };
  if (ball.extraType === 'WD') return { label: 'WD', title: 'Wide', cls: 'bg-[#FACC15] text-[#0D1530]' };
  if (ball.extraType === 'NB') return { label: 'NB', title: 'No-ball', cls: 'bg-[#FACC15] text-[#0D1530]' };
  if (ball.runs === 6) return { label: '6', title: 'SIX!', cls: 'bg-[#EF4444] text-white' };
  if (ball.runs === 4) return { label: '4', title: 'FOUR!', cls: 'bg-[#2546F0] text-white' };
  if (ball.runs === 0) return { label: '0', title: 'Dot ball', cls: 'bg-[#E9EEF7] text-[#0D1530]' };
  if (ball.runs === 1) return { label: '1', title: 'Single', cls: 'bg-[#E9EEF7] text-[#0D1530]' };
  return { label: String(ball.runs), title: `${ball.batter} runs ${ball.runs}`, cls: 'bg-[#E9EEF7] text-[#0D1530]' };
}

export default function BallFeed({ balls, scorecard, forceTab = null }) {
  const [internalTab, setInternalTab] = useState('commentary');
  const activeTab = forceTab || internalTab;
  const ordered = [...balls].reverse().slice(0, 40);
  const activeInn = scorecard?.innings?.[scorecard.currentInnings - 1] || scorecard?.innings?.[0];
  const batters = activeInn?.batters || [];
  const bowlers = activeInn?.bowlers || [];

  return (
    <section
      aria-label="Ball-by-ball commentary and scorecard"
      className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-sm"
    >
      {!forceTab && (
        <div className="mb-5">
          <h2 className="text-lg font-extrabold text-[#0D1530] tracking-tight mb-3">
            Every ball, as it happens
          </h2>
          <div className="inline-flex items-center gap-1 rounded-full bg-[#F1F4FA] p-1">
            <button
              type="button"
              onClick={() => setInternalTab('commentary')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                activeTab === 'commentary'
                  ? 'bg-[#0D1530] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0D1530]'
              }`}
            >
              Commentary
            </button>
            <button
              type="button"
              onClick={() => setInternalTab('scorecard')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                activeTab === 'scorecard'
                  ? 'bg-[#0D1530] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0D1530]'
              }`}
            >
              Scorecard
            </button>
          </div>
        </div>
      )}

      {activeTab === 'commentary' ? (
        <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1" role="log" aria-live="polite">
          {ordered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Waiting for the first delivery to be bowled…
            </div>
          ) : (
            ordered.map((ball) => {
              const badge = ballBadge(ball);
              return (
                <article
                  key={ball.seq}
                  className="flex items-start gap-3.5 rounded-2xl bg-[#F8FAFD] hover:bg-[#F1F5FC] border border-slate-100 px-4 py-3.5 transition animate-ball-in"
                >
                  <span
                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-extrabold text-[#0D1530] truncate">
                        {badge.title} {ball.isWicket || ball.runs >= 4 ? ball.batter : ''}
                      </p>
                      <span className="text-xs font-semibold text-slate-400 tabular-nums shrink-0">
                        {ball.overLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {ball.commentary || `${ball.bowler} to ${ball.batter}`}
                    </p>
                  </div>
                </article>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Batters Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <div className="bg-[#F8FAFD] px-4 py-2.5 border-b border-slate-200/80 text-xs font-bold text-[#0D1530]">
              Batting — {scorecard?.battingTeam || 'Team A'}
            </div>
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-slate-100 bg-white">
                <tr>
                  <th className="py-2 px-4 font-semibold">Batter</th>
                  <th className="py-2 px-2 text-right font-semibold">R</th>
                  <th className="py-2 px-2 text-right font-semibold">B</th>
                  <th className="py-2 px-2 text-right font-semibold">4s</th>
                  <th className="py-2 px-2 text-right font-semibold">6s</th>
                  <th className="py-2 px-4 text-right font-semibold">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batters.length > 0 ? (
                  batters.map((b) => (
                    <tr key={b.name} className="hover:bg-[#F8FAFD]">
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-[#0D1530]">
                          {b.name} {!b.out && <span className="text-[#2546F0]">*</span>}
                        </div>
                        <div className="text-[10px] text-slate-400">{b.dismissal}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-extrabold text-[#0D1530] tabular-nums">{b.runs}</td>
                      <td className="py-2.5 px-2 text-right text-slate-500 tabular-nums">{b.balls}</td>
                      <td className="py-2.5 px-2 text-right text-slate-500 tabular-nums">{b.fours}</td>
                      <td className="py-2.5 px-2 text-right text-slate-500 tabular-nums">{b.sixes}</td>
                      <td className="py-2.5 px-4 text-right text-slate-600 font-medium tabular-nums">{b.strikeRate}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      No batting stats yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Bowlers Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <div className="bg-[#F8FAFD] px-4 py-2.5 border-b border-slate-200/80 text-xs font-bold text-[#0D1530]">
              Bowling — {scorecard?.bowlingTeam || 'Team B'}
            </div>
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-slate-100 bg-white">
                <tr>
                  <th className="py-2 px-4 font-semibold">Bowler</th>
                  <th className="py-2 px-2 text-right font-semibold">O</th>
                  <th className="py-2 px-2 text-right font-semibold">R</th>
                  <th className="py-2 px-2 text-right font-semibold">W</th>
                  <th className="py-2 px-4 text-right font-semibold">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bowlers.length > 0 ? (
                  bowlers.map((bw) => (
                    <tr key={bw.name} className="hover:bg-[#F8FAFD]">
                      <td className="py-2.5 px-4 font-bold text-[#0D1530]">{bw.name}</td>
                      <td className="py-2.5 px-2 text-right text-slate-500 tabular-nums">{bw.overs}</td>
                      <td className="py-2.5 px-2 text-right text-slate-500 tabular-nums">{bw.runs}</td>
                      <td className="py-2.5 px-2 text-right font-extrabold text-[#DC2626] tabular-nums">{bw.wickets}</td>
                      <td className="py-2.5 px-4 text-right text-slate-600 font-medium tabular-nums">{bw.economy}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No bowling stats yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

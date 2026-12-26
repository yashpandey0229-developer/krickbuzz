import React, { useState } from 'react';
import { Bell, BellRing, Trophy, Zap, WifiOff, ChevronDown, ChevronUp } from 'lucide-react';

function pillClass(pill) {
  if (pill === 'W') return 'bg-rose-600 text-white border-rose-400/50';
  if (pill === '6') return 'bg-emerald-500 text-slate-950 border-emerald-300/60';
  if (pill === '4') return 'bg-sky-500 text-slate-950 border-sky-300/60';
  if (pill.includes('WD') || pill.includes('NB')) return 'bg-amber-500/20 text-amber-300 border-amber-400/40';
  if (pill === '0') return 'bg-slate-800 text-slate-400 border-slate-700';
  return 'bg-slate-700/80 text-slate-100 border-slate-600';
}

export default function Scoreboard({
  scorecard,
  summaries,
  isOffline,
  cachedAt,
  pushEnabled,
  pushLoading,
  onTogglePush,
}) {
  const [showFullCard, setShowFullCard] = useState(false);

  if (!scorecard) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 animate-pulse">
        <div className="h-5 w-40 rounded bg-slate-800 mb-3" />
        <div className="h-10 w-52 rounded bg-slate-800 mb-4" />
        <div className="h-4 w-72 rounded bg-slate-800" />
      </div>
    );
  }

  const activeInn = scorecard.innings?.[scorecard.currentInnings - 1] || scorecard.innings?.[0];
  const topBatters = (activeInn?.batters || []).slice(0, 4);
  const topBowlers = (activeInn?.bowlers || []).slice(0, 3);

  return (
    <section
      aria-label="Live Match Scoreboard"
      className="rounded-2xl border border-slate-800/90 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-[#0f1c38]/90 shadow-2xl shadow-black/40 overflow-hidden"
    >
      {isOffline && (
        <div
          role="status"
          className="flex items-center gap-2 bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-200"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            Offline mode — showing cached scorecard
            {cachedAt ? ` from ${new Date(cachedAt).toLocaleTimeString()}` : ''}.
          </span>
        </div>
      )}

      <div className="p-5 sm:p-6">
        {/* Top Row: Match Title + Push Alerts */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 border border-rose-500/40 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-rose-300 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-live-dot" />
              Live
            </span>
            <h2 className="text-sm sm:text-base font-semibold text-slate-200">
              {scorecard.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onTogglePush}
            disabled={pushLoading}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-emerald-400/60 ${
              pushEnabled
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
            aria-label={pushEnabled ? 'Wicket push alerts enabled' : 'Enable wicket push alerts'}
          >
            {pushEnabled ? (
              <BellRing className="h-3.5 w-3.5" />
            ) : (
              <Bell className="h-3.5 w-3.5" />
            )}
            <span>{pushEnabled ? 'Wicket Alerts On' : 'Wicket Alerts'}</span>
          </button>
        </div>

        {/* Main Score Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400 mb-1">
              {scorecard.battingTeam} · Innings {scorecard.currentInnings} of 2
            </p>
            <div className="flex items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white tabular-nums">
                {scorecard.runs}/{scorecard.wickets}
              </span>
              <span className="text-lg sm:text-xl font-semibold text-slate-300 tabular-nums">
                ({scorecard.overs} ov)
              </span>
            </div>
            {scorecard.target !== null && (
              <p className="mt-1.5 text-xs sm:text-sm text-emerald-300 font-medium">
                Target {scorecard.target} · Need {scorecard.requiredRuns} off {scorecard.ballsRemaining} balls
                {scorecard.requiredRunRate !== null ? ` (RRR ${scorecard.requiredRunRate})` : ''}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 sm:gap-3">
            <StatPill label="CRR" value={scorecard.runRate.toFixed(2)} />
            <StatPill label="4s / 6s" value={`${scorecard.fours} / ${scorecard.sixes}`} />
            <StatPill label="Extras" value={scorecard.extras} />
            <StatPill label="Seq" value={`#${scorecard.lastSeq}`} />
          </div>
        </div>

        {/* This Over Pills */}
        <div className="mt-5 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 mr-1">
              This Over
            </span>
            {scorecard.currentOverPills?.length > 0 ? (
              scorecard.currentOverPills.map((p, idx) => (
                <span
                  key={`${p}-${idx}`}
                  className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full border px-2 text-xs font-bold tabular-nums animate-ball-in ${pillClass(
                    p
                  )}`}
                >
                  {p}
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-500">Waiting for first delivery…</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFullCard((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 transition focus:outline-none focus:underline"
          >
            {showFullCard ? (
              <>
                Hide scorecard <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Full scorecard <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>

        {/* Expandable Batting & Bowling Tables */}
        {showFullCard && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-800/80">
            <div className="rounded-xl bg-slate-950/60 border border-slate-800/80 overflow-x-auto">
              <div className="px-3 py-2 border-b border-slate-800 text-xs font-semibold text-slate-300">
                Batters ({scorecard.battingTeam})
              </div>
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-slate-800/60">
                  <tr>
                    <th className="py-1.5 px-3">Batter</th>
                    <th className="py-1.5 px-2 text-right">R</th>
                    <th className="py-1.5 px-2 text-right">B</th>
                    <th className="py-1.5 px-2 text-right">4s/6s</th>
                    <th className="py-1.5 px-3 text-right">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {topBatters.length > 0 ? (
                    topBatters.map((b) => (
                      <tr key={b.name} className="hover:bg-slate-800/30">
                        <td className="py-1.5 px-3">
                          <div className="font-medium text-slate-100">
                            {b.name} {!b.out && <span className="text-emerald-400">*</span>}
                          </div>
                          <div className="text-[10px] text-slate-500">{b.dismissal}</div>
                        </td>
                        <td className="py-1.5 px-2 text-right font-bold text-white tabular-nums">{b.runs}</td>
                        <td className="py-1.5 px-2 text-right text-slate-300 tabular-nums">{b.balls}</td>
                        <td className="py-1.5 px-2 text-right text-slate-400 tabular-nums">
                          {b.fours}/{b.sixes}
                        </td>
                        <td className="py-1.5 px-3 text-right text-slate-300 tabular-nums">{b.strikeRate}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-3 px-3 text-slate-500 text-center">
                        No batting entries yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl bg-slate-950/60 border border-slate-800/80 overflow-x-auto">
              <div className="px-3 py-2 border-b border-slate-800 text-xs font-semibold text-slate-300">
                Bowlers ({scorecard.bowlingTeam})
              </div>
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-slate-800/60">
                  <tr>
                    <th className="py-1.5 px-3">Bowler</th>
                    <th className="py-1.5 px-2 text-right">O</th>
                    <th className="py-1.5 px-2 text-right">R</th>
                    <th className="py-1.5 px-2 text-right">W</th>
                    <th className="py-1.5 px-3 text-right">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {topBowlers.length > 0 ? (
                    topBowlers.map((bw) => (
                      <tr key={bw.name} className="hover:bg-slate-800/30">
                        <td className="py-1.5 px-3 font-medium text-slate-100">{bw.name}</td>
                        <td className="py-1.5 px-2 text-right text-slate-300 tabular-nums">{bw.overs}</td>
                        <td className="py-1.5 px-2 text-right text-slate-300 tabular-nums">{bw.runs}</td>
                        <td className="py-1.5 px-2 text-right font-bold text-rose-300 tabular-nums">
                          {bw.wickets}
                        </td>
                        <td className="py-1.5 px-3 text-right text-slate-300 tabular-nums">{bw.economy}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-3 px-3 text-slate-500 text-center">
                        No bowling entries yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* G2: AI Innings Summary Banner */}
        {summaries?.length > 0 && (
          <div className="mt-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3.5">
            {summaries.map((sum) => (
              <div key={sum.innings} className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                  <Trophy className="h-3.5 w-3.5" />
                  <span>AI Innings {sum.innings} Summary</span>
                </div>
                <p className="text-xs text-slate-200">{sum.summary}</p>
                <ul className="space-y-1 pt-1">
                  {sum.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[11px] text-slate-300">
                      <Zap className="h-3 w-3 text-amber-400 mt-0.5 shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function StatPill({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-center min-w-[68px]">
      <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
        {label}
      </div>
      <div className="text-sm font-bold text-slate-100 tabular-nums">{value}</div>
    </div>
  );
}

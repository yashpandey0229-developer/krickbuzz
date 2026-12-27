import React from 'react';
import { WifiOff, Trophy, Zap } from 'lucide-react';

function heroPillClass(pill) {
  if (pill === 'W') return 'bg-[#EF4444] text-white';
  if (pill === '6') return 'bg-[#EF4444] text-white';
  if (pill === '4') return 'bg-[#2546F0] text-white';
  if (pill.includes('WD') || pill.includes('NB')) return 'bg-[#FACC15] text-[#0D1530]';
  return 'bg-[#E2E8F0] text-[#0D1530]';
}

function heroHeadline(scorecard, lastBall) {
  if (lastBall?.isWicket) return { prefix: `${scorecard.battingTeam} lose a`, accent: 'big wicket.' };
  if (lastBall?.runs === 6) return { prefix: `${scorecard.battingTeam} are`, accent: 'on fire.' };
  if (lastBall?.runs === 4) return { prefix: `${scorecard.battingTeam} find`, accent: 'the gap.' };
  if (scorecard.runRate >= 10) return { prefix: `${scorecard.battingTeam} are`, accent: 'on fire.' };
  if (scorecard.runRate >= 7.5) return { prefix: `${scorecard.battingTeam} are`, accent: 'cruising.' };
  return { prefix: `${scorecard.battingTeam} are`, accent: 'building.' };
}

function StadiumIllustration({ lastBall }) {
  const badgeText = lastBall?.isWicket
    ? 'OUT!'
    : lastBall?.runs === 6
    ? 'SIX!'
    : lastBall?.runs === 4
    ? 'FOUR!'
    : 'LIVE';
  const badgeBg = lastBall?.isWicket || lastBall?.runs === 6 ? '#FFFFFF' : '#FACC15';

  return (
    <svg
      viewBox="0 0 360 220"
      className="w-full h-full rounded-2xl overflow-hidden shadow-inner"
      role="img"
      aria-label="Cricket stadium illustration"
    >
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#142352" />
          <stop offset="70%" stopColor="#2647A8" />
          <stop offset="100%" stopColor="#3B63D6" />
        </linearGradient>
        <linearGradient id="turfGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#16A34A" />
        </linearGradient>
      </defs>

      {/* Night sky */}
      <rect width="360" height="220" fill="url(#skyGrad)" />

      {/* Floodlights */}
      <rect x="34" y="34" width="6" height="86" fill="#0F172A" opacity="0.6" />
      <rect x="20" y="26" width="34" height="14" rx="4" fill="#1E293B" />
      <circle cx="29" cy="33" r="2.5" fill="#FEF08A" />
      <circle cx="37" cy="33" r="2.5" fill="#FEF08A" />
      <circle cx="45" cy="33" r="2.5" fill="#FEF08A" />

      <rect x="318" y="34" width="6" height="86" fill="#0F172A" opacity="0.6" />
      <rect x="304" y="26" width="34" height="14" rx="4" fill="#1E293B" />
      <circle cx="313" cy="33" r="2.5" fill="#FEF08A" />
      <circle cx="321" cy="33" r="2.5" fill="#FEF08A" />
      <circle cx="329" cy="33" r="2.5" fill="#FEF08A" />

      {/* Glowing moon / ball trajectory accent */}
      <circle cx="295" cy="56" r="24" fill="#FDE047" opacity="0.22" />
      <circle cx="295" cy="56" r="16" fill="#FACC15" />

      {/* Stadium crowd stands */}
      <path d="M0 130 Q180 96 360 130 L360 175 L0 175 Z" fill="#1E3A8A" />
      <path d="M0 144 Q180 112 360 144 L360 175 L0 175 Z" fill="#2546F0" opacity="0.85" />
      {Array.from({ length: 24 }).map((_, i) => (
        <circle
          key={`c1-${i}`}
          cx={12 + i * 14.5}
          cy={131 - Math.sin((i / 23) * Math.PI) * 16}
          r="2.4"
          fill={i % 3 === 0 ? '#FACC15' : i % 3 === 1 ? '#FFFFFF' : '#93C5FD'}
          opacity="0.9"
        />
      ))}
      {Array.from({ length: 24 }).map((_, i) => (
        <circle
          key={`c2-${i}`}
          cx={10 + i * 14.5}
          cy={145 - Math.sin((i / 23) * Math.PI) * 15}
          r="2.2"
          fill={i % 2 === 0 ? '#F87171' : '#FDE047'}
          opacity="0.85"
        />
      ))}

      {/* Outfield turf */}
      <rect x="0" y="156" width="360" height="64" fill="url(#turfGrad)" />
      {/* Pitch strip */}
      <polygon points="108,220 202,220 178,162 132,162" fill="#E5C08D" opacity="0.9" />

      {/* Stumps */}
      <rect x="116" y="160" width="3.5" height="30" rx="1.5" fill="#991B1B" />
      <rect x="123" y="160" width="3.5" height="30" rx="1.5" fill="#DC2626" />
      <rect x="130" y="160" width="3.5" height="30" rx="1.5" fill="#991B1B" />
      <rect x="115" y="159" width="19" height="2.5" rx="1" fill="#FDE68A" />

      {/* Batter character */}
      <g transform="translate(150, 86)">
        {/* Shadow */}
        <ellipse cx="26" cy="112" rx="22" ry="6" fill="#0F172A" opacity="0.2" />
        {/* Legs / Pads */}
        <rect x="14" y="76" width="11" height="34" rx="5" fill="#1E3A8A" />
        <rect x="29" y="74" width="11" height="36" rx="5" fill="#2546F0" transform="rotate(-10 34 90)" />
        {/* Torso Jersey */}
        <rect x="10" y="38" width="32" height="44" rx="10" fill="#2546F0" />
        <rect x="10" y="46" width="32" height="6" fill="#FACC15" opacity="0.85" />
        {/* Head & Helmet */}
        <circle cx="27" cy="24" r="14" fill="#FDBA74" />
        <path d="M13 24 Q13 8 27 8 Q41 8 41 24 Z" fill="#1D4ED8" />
        <rect x="26" y="21" width="16" height="3" rx="1.5" fill="#0F172A" />
        {/* Arms & Cricket Bat */}
        <g transform="rotate(-38 36 46)">
          <rect x="34" y="20" width="6" height="22" rx="2" fill="#0F172A" />
          <rect x="30" y="-18" width="14" height="42" rx="3" fill="#F5D08A" stroke="#D97706" strokeWidth="1.2" />
        </g>
        <path d="M34 46 L48 36" stroke="#1D4ED8" strokeWidth="9" strokeLinecap="round" />
      </g>

      {/* Ball flight arc */}
      <path
        d="M196 106 Q230 64 268 48"
        stroke="#FEF08A"
        strokeWidth="2.5"
        strokeDasharray="6 5"
        fill="none"
        opacity="0.85"
      />
      <circle cx="145" cy="82" r="5" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.5" />

      {/* Speech bubble badge */}
      <g transform="translate(80, 44)">
        <rect width="68" height="30" rx="8" fill={badgeBg} />
        <text
          x="34"
          y="20"
          textAnchor="middle"
          fill="#0D1530"
          fontSize="13"
          fontWeight="900"
          fontFamily="Inter, sans-serif"
        >
          {badgeText}
        </text>
      </g>
    </svg>
  );
}

export default function Scoreboard({ scorecard, lastBall, summaries, isOffline, cachedAt }) {
  if (!scorecard) {
    return (
      <div className="rounded-3xl bg-white border border-slate-200/80 p-8 animate-pulse shadow-sm">
        <div className="h-6 w-48 rounded-lg bg-slate-200 mb-4" />
        <div className="h-12 w-40 rounded-lg bg-slate-200 mb-3" />
        <div className="h-4 w-64 rounded-lg bg-slate-200" />
      </div>
    );
  }

  const activeInn = scorecard.innings?.[scorecard.currentInnings - 1] || scorecard.innings?.[0];
  const topBatter = activeInn?.batters?.[0];
  const projected =
    scorecard.target !== null
      ? scorecard.target
      : scorecard.legalBalls > 0
      ? Math.round((scorecard.runs / scorecard.legalBalls) * scorecard.maxOvers * 6)
      : 0;
  const headline = heroHeadline(scorecard, lastBall);

  return (
    <div className="space-y-4">
      {isOffline && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-800"
        >
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            Offline mode — showing cached scorecard
            {cachedAt ? ` from ${new Date(cachedAt).toLocaleTimeString()}` : ''}.
          </span>
        </div>
      )}

      {/* Desktop Hero Card (Light white card with stadium illustration) */}
      <section
        aria-label="Live Match Scoreboard"
        className="hidden sm:grid sm:grid-cols-12 gap-6 items-center rounded-3xl bg-white border border-slate-200/80 p-6 lg:p-8 shadow-sm"
      >
        <div className="sm:col-span-7 space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444] animate-live-dot" />
            <span>LIVE · {scorecard.title}</span>
          </div>

          <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-[#0D1530] leading-tight">
            {headline.prefix} <span className="text-[#2546F0]">{headline.accent}</span>
          </h1>

          <p className="text-sm text-slate-500 max-w-lg">
            {scorecard.sixes} sixes in {scorecard.overs} overs
            {topBatter ? `, and ${topBatter.name} is leading with ${topBatter.runs} (${topBatter.balls}).` : '.'}{' '}
            Don&apos;t look away.
          </p>

          <div className="flex items-baseline gap-3 pt-1">
            <span className="text-5xl lg:text-6xl font-black tracking-tight text-[#0D1530] tabular-nums">
              {scorecard.runs}/{scorecard.wickets}
            </span>
            <span className="text-lg font-bold text-slate-400 tabular-nums">
              {scorecard.overs} ov
            </span>
          </div>

          {scorecard.target !== null && (
            <p className="text-xs font-semibold text-[#2546F0]">
              Target {scorecard.target} · Need {scorecard.requiredRuns} off {scorecard.ballsRemaining} balls (RRR {scorecard.requiredRunRate})
            </p>
          )}

          <div className="flex items-center gap-2 pt-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-400 mr-1">This over</span>
            {scorecard.currentOverPills?.length > 0 ? (
              scorecard.currentOverPills.map((p, idx) => (
                <span
                  key={`${p}-${idx}`}
                  className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-xs font-extrabold tabular-nums animate-ball-in ${heroPillClass(p)}`}
                >
                  {p}
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-400">Waiting for first ball…</span>
            )}
          </div>
        </div>

        <div className="sm:col-span-5 h-56 lg:h-60">
          <StadiumIllustration lastBall={lastBall} />
        </div>
      </section>

      {/* Mobile Electric Blue Hero Card */}
      <section
        aria-label="Live Match Scoreboard Mobile"
        className="sm:hidden rounded-3xl bg-[#2546F0] text-white p-5 shadow-lg shadow-blue-600/20"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-100">
              <span className="h-2 w-2 rounded-full bg-[#FACC15] animate-live-dot" />
              <span>LIVE · {scorecard.teamA} vs {scorecard.teamB}</span>
            </div>
            <div className="text-4xl font-black tracking-tight tabular-nums mt-1">
              {scorecard.runs}/{scorecard.wickets}
            </div>
            <div className="text-xs text-blue-100 font-medium mt-0.5 tabular-nums">
              {scorecard.overs} ov · CRR {scorecard.runRate.toFixed(2)}
            </div>
          </div>

          <div className="h-14 w-14 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <span className="text-2xl font-black text-[#FACC15]">
              {lastBall?.isWicket ? 'W' : lastBall?.runs === 6 ? '6' : lastBall?.runs === 4 ? '4' : '●'}
            </span>
          </div>
        </div>

        {topBatter && (
          <p className="text-xs text-blue-100 mt-3">
            {topBatter.name} <strong className="text-white">{topBatter.runs} ({topBatter.balls})</strong> is at the crease
          </p>
        )}

        <div className="flex items-center gap-1.5 mt-3 pt-3 border-t border-white/15 flex-wrap">
          {scorecard.currentOverPills?.length > 0 ? (
            scorecard.currentOverPills.map((p, idx) => (
              <span
                key={`m-${p}-${idx}`}
                className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold tabular-nums ${heroPillClass(p)}`}
              >
                {p}
              </span>
            ))
          ) : (
            <span className="text-xs text-blue-200">Waiting for first ball…</span>
          )}
        </div>
      </section>

      {/* 4-Card KPI Strip (Desktop & Tablet) */}
      <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white border border-slate-200/80 px-5 py-4 shadow-sm">
          <div className="text-xs font-medium text-slate-400">Run rate</div>
          <div className="text-2xl font-black text-[#0D1530] tabular-nums mt-0.5">
            {scorecard.runRate.toFixed(2)}
          </div>
        </div>

        <div className="rounded-2xl bg-[#2546F0] px-5 py-4 shadow-md shadow-blue-600/20 text-white">
          <div className="text-xs font-medium text-blue-100">
            {scorecard.target !== null ? 'Target' : 'Projected score'}
          </div>
          <div className="text-2xl font-black tabular-nums mt-0.5">
            {projected}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/80 px-5 py-4 shadow-sm">
          <div className="text-xs font-medium text-slate-400">Fours / Sixes</div>
          <div className="text-2xl font-black text-[#0D1530] tabular-nums mt-0.5">
            {scorecard.fours} / {scorecard.sixes}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/80 px-5 py-4 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-400">At the crease</div>
            <div className="text-sm font-bold text-[#0D1530] truncate mt-1">
              {topBatter ? `${topBatter.name} *` : '—'}
            </div>
          </div>
          {topBatter && (
            <div className="text-right shrink-0">
              <span className="text-xl font-black text-[#0D1530] tabular-nums">{topBatter.runs}</span>
              <span className="text-xs font-medium text-slate-400 ml-1 tabular-nums">
                ({topBatter.balls})
              </span>
            </div>
          )}
        </div>
      </div>

      {/* G2: AI Innings Summary Banner */}
      {summaries?.length > 0 && (
        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-4">
          {summaries.map((sum) => (
            <div key={sum.innings} className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700">
                <Trophy className="h-4 w-4" />
                <span>AI Innings {sum.innings} Summary</span>
              </div>
              <p className="text-xs text-slate-700 font-medium">{sum.summary}</p>
              <ul className="space-y-1 pt-1">
                {sum.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-[11px] text-slate-600">
                    <Zap className="h-3.5 w-3.5 text-amber-500 mt-0.5 shrink-0" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

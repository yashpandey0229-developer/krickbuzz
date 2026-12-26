import React, { useState } from 'react';
import { ShieldCheck, Play, Zap } from 'lucide-react';
import { apiRequest } from '../api';

export default function AdminControls({ matchId, user }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  if (!user || user.role !== 'admin') return null;

  async function simulate(override = null, label = 'Next ball') {
    setBusy(true);
    setMsg('');
    try {
      const data = await apiRequest(`/api/matches/${matchId}/simulate`, {
        method: 'POST',
        body: JSON.stringify(override || {}),
      });
      setMsg(`Simulated ${label} (seq #${data.ball.seq})`);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
        <ShieldCheck className="h-4 w-4" />
        <span>Admin Simulator Controls</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => simulate(null, 'random ball')}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 transition"
        >
          <Play className="h-3 w-3" /> Next Ball
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => simulate({ runs: 6 }, 'SIX')}
          className="inline-flex items-center gap-1 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 transition"
        >
          <Zap className="h-3 w-3" /> Hit 6
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => simulate({ isWicket: true, wicketType: 'bowled' }, 'WICKET')}
          className="inline-flex items-center gap-1 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-bold text-white transition"
        >
          Wicket
        </button>
        {msg && <span className="text-[11px] text-emerald-200">{msg}</span>}
      </div>
    </div>
  );
}

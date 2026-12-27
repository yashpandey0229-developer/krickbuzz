import React, { useState } from 'react';
import { ShieldCheck, Play, Zap } from 'lucide-react';
import { apiRequest } from '../api';

export default function AdminControls({ matchId, user }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  if (!user || user.role !== 'admin') return null;

  async function simulate(override = null, label = 'next ball') {
    setBusy(true);
    setMsg('');
    try {
      const data = await apiRequest(`/api/matches/${matchId}/simulate`, {
        method: 'POST',
        body: JSON.stringify(override || {}),
      });
      setMsg(`Simulated ${label} (#${data.ball.seq})`);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
        <ShieldCheck className="h-4 w-4 text-emerald-600" />
        <span>Admin Simulator Controls</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => simulate(null, 'random ball')}
          className="inline-flex items-center gap-1 rounded-full bg-[#0D1530] hover:bg-slate-800 disabled:opacity-50 px-3 py-1.5 text-[11px] font-bold text-white transition"
        >
          <Play className="h-3 w-3" /> Next Ball
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => simulate({ runs: 6 }, 'SIX')}
          className="inline-flex items-center gap-1 rounded-full bg-[#2546F0] hover:bg-[#1D3AD6] disabled:opacity-50 px-3 py-1.5 text-[11px] font-bold text-white transition"
        >
          <Zap className="h-3 w-3" /> Hit 6
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => simulate({ isWicket: true, wicketType: 'bowled' }, 'WICKET')}
          className="inline-flex items-center gap-1 rounded-full bg-[#EF4444] hover:bg-red-600 disabled:opacity-50 px-3 py-1.5 text-[11px] font-bold text-white transition"
        >
          Wicket
        </button>
        {msg && <span className="text-[11px] font-medium text-emerald-700">{msg}</span>}
      </div>
    </div>
  );
}

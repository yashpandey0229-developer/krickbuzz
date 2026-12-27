import React, { useState } from 'react';
import { apiRequest, saveAuth } from '../api';

function CricketBallArt() {
  return (
    <svg viewBox="0 0 220 220" className="w-44 h-44 mx-auto drop-shadow-xl" aria-hidden="true">
      <circle cx="110" cy="110" r="88" fill="#3B5BF5" opacity="0.55" />
      <circle cx="110" cy="110" r="62" fill="#EF4444" />
      <path
        d="M66 80 Q110 112 154 140"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        strokeDasharray="6 5"
        fill="none"
        opacity="0.95"
      />
      <path
        d="M61 88 Q105 120 149 148"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeDasharray="4 5"
        fill="none"
        opacity="0.7"
      />
      <path
        d="M71 72 Q115 104 159 132"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeDasharray="4 5"
        fill="none"
        opacity="0.7"
      />
      <ellipse cx="110" cy="186" rx="44" ry="8" fill="#0D1530" opacity="0.25" />
    </svg>
  );
}

export default function AuthModal({ isOpen, onClose, onSuccess }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  async function doAuth(endpoint, payload) {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      saveAuth(data.token, data.user);
      onSuccess(data.user);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
    const payload = mode === 'login' ? { email, password } : { name, email, password };
    doAuth(endpoint, payload);
  }

  function loginDemo(type) {
    if (type === 'admin') {
      doAuth('/api/auth/login', { email: 'admin@krikbuzz.live', password: 'Admin@12345' });
    } else {
      doAuth('/api/auth/login', { email: 'fan@krikbuzz.live', password: 'Fan@12345' });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1530]/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'login' ? 'Welcome back' : 'Create account'}
    >
      <div className="w-full max-w-3xl rounded-3xl overflow-hidden bg-white shadow-2xl grid grid-cols-1 md:grid-cols-12">
        {/* Left Electric Blue Panel */}
        <div className="hidden md:flex md:col-span-5 flex-col justify-between bg-[#2546F0] text-white p-8">
          <div className="font-extrabold text-lg tracking-tight">
            Krikbuzz <span className="text-[#FACC15]">Live</span>
          </div>

          <div className="my-6">
            <CricketBallArt />
          </div>

          <div>
            <h3 className="text-2xl font-black leading-tight tracking-tight">
              Don&apos;t just watch.
              <br />
              Play along.
            </h3>
            <p className="text-xs text-blue-100 mt-2 leading-relaxed">
              Predict overs, climb the leaderboard and cheer with fans.
            </p>
          </div>
        </div>

        {/* Right White Form Panel */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-xl font-black text-[#0D1530] tracking-tight">
              {mode === 'login' ? 'Welcome back' : 'Create account'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-semibold text-[#2546F0] hover:underline"
            >
              Back to match
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-full bg-[#F1F4FA] p-1 mb-5">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`rounded-full py-2 text-xs font-bold transition ${
                mode === 'login'
                  ? 'bg-[#2546F0] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0D1530]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`rounded-full py-2 text-xs font-bold transition ${
                mode === 'signup'
                  ? 'bg-[#2546F0] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0D1530]'
              }`}
            >
              Sign up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-[#0D1530] mb-1">Full name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Virat Fan"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0D1530] focus:border-[#2546F0] focus:outline-none"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#0D1530] mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0D1530] focus:border-[#2546F0] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0D1530] mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0D1530] focus:border-[#2546F0] focus:outline-none"
              />
            </div>

            {error && (
              <p role="alert" className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-[#0D1530] hover:bg-slate-800 disabled:opacity-50 py-2.5 text-sm font-bold text-white transition"
            >
              {loading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <div className="mt-3 space-y-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => loginDemo('fan')}
              className="w-full rounded-full border border-slate-200 hover:border-[#2546F0] hover:text-[#2546F0] py-2 text-xs font-bold text-[#0D1530] transition"
            >
              Try as demo fan
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => loginDemo('admin')}
              className="w-full text-center text-[11px] font-semibold text-slate-400 hover:text-[#0D1530] transition"
            >
              Sign in as demo admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

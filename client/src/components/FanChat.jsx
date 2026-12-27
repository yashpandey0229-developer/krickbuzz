import React, { useEffect, useRef, useState } from 'react';
import { Send, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../api';

export default function FanChat({ matchId, messages, user, onRequireAuth }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleSend(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setError(null);
    try {
      await apiRequest(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        body: JSON.stringify({ text: trimmed }),
      });
      setText('');
    } catch (err) {
      if (err.status === 422) {
        setError(`Blocked by AI moderation: ${err.message}`);
      } else if (err.status === 429) {
        setError('Slow down! Limit is 5 messages per 10 seconds.');
      } else {
        setError(err.message);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-label="Live fan chat"
      className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-sm flex flex-col max-h-[380px]"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-[#0D1530] tracking-tight">
            {messages.length === 0 ? 'The stands are quiet' : 'Fan chat'}
          </h3>
          <p className="text-[11px] text-slate-400">
            Be the first to cheer. Chat is AI moderated.
          </p>
        </div>
        <span className="text-[10px] font-semibold text-slate-400 bg-[#F4F6FB] px-2 py-0.5 rounded-full">
          5 / 10s
        </span>
      </div>

      {messages.length > 0 && (
        <div className="flex-1 overflow-y-auto space-y-2 mb-3 pr-1 max-h-48" role="log" aria-live="polite">
          {messages.map((m) => {
            const mine = user && m.userId === user.id;
            return (
              <div
                key={m.id}
                className={`rounded-2xl px-3 py-2 text-xs max-w-[90%] ${
                  mine
                    ? 'ml-auto bg-[#2546F0] text-white'
                    : 'bg-[#F4F6FB] text-[#0D1530]'
                }`}
              >
                <div
                  className={`text-[10px] font-bold mb-0.5 ${
                    mine ? 'text-blue-100' : 'text-slate-400'
                  }`}
                >
                  {m.userName}
                </div>
                <p className="break-words">{m.text}</p>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-2 flex items-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-700"
        >
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {user ? (
        <form onSubmit={handleSend} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Cheer for your team…"
            maxLength={300}
            aria-label="Chat message"
            className="flex-1 min-w-0 rounded-full border border-slate-200 bg-[#F8FAFD] px-4 py-2 text-xs text-[#0D1530] placeholder-slate-400 focus:border-[#2546F0] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending}
            aria-label="Send message"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2546F0] hover:bg-[#1D3AD6] disabled:opacity-50 text-white transition"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={onRequireAuth}
          className="text-left text-xs font-bold text-[#2546F0] hover:underline pt-1"
        >
          Sign in to join fan chat
        </button>
      )}
    </section>
  );
}

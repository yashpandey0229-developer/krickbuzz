import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';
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
      className="rounded-2xl border border-slate-800/90 bg-slate-900/80 flex flex-col h-[340px]"
    >
      <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-slate-100">Fan Chat</h3>
        </div>
        <span className="text-[10px] text-slate-400">AI Moderated · 5/10s</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2" role="log" aria-live="polite">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">
            No messages yet. Start cheering!
          </p>
        ) : (
          messages.map((m) => {
            const mine = user && m.userId === user.id;
            return (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2 text-xs max-w-[90%] ${
                  mine
                    ? 'ml-auto bg-sky-500/20 border border-sky-400/30 text-sky-50'
                    : 'bg-slate-950/70 border border-slate-800 text-slate-200'
                }`}
              >
                <div className="text-[10px] font-semibold text-slate-400 mb-0.5">
                  {m.userName}
                </div>
                <p className="break-words">{m.text}</p>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div
          role="alert"
          className="mx-3 mb-2 flex items-center gap-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 px-2.5 py-1.5 text-[11px] text-rose-200"
        >
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSend} className="p-3 pt-1 flex gap-2 border-t border-slate-800/60">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={user ? 'Say something about the match…' : 'Sign in to join chat…'}
          maxLength={300}
          aria-label="Chat message"
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending}
          aria-label="Send message"
          className="inline-flex items-center justify-center rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 px-3 text-slate-950 transition focus:outline-none focus:ring-2 focus:ring-sky-300"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}

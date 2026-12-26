import React, { useState } from 'react';
import { Sparkles, Mic, MicOff, Send } from 'lucide-react';
import { apiRequest } from '../api';

const QUICK_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current score?',
  'Who is the best bowler?',
  'How many sixes so far?',
];

export default function AskMatch({ matchId }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [listening, setListening] = useState(false);

  async function submitQuestion(qText) {
    const q = (qText ?? question).trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      });
      setAnswer(data.answer);
      setQuestion(q);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleVoiceInput() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    setError(null);

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuestion(transcript);
        submitQuestion(transcript);
      }
    };
    recognition.onerror = () => {
      setError('Could not capture voice audio. Please try again.');
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
    };
    recognition.start();
  }

  return (
    <section
      aria-label="Ask the match AI assistant"
      className="rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-slate-900/90 to-indigo-950/35 p-4 space-y-3"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-400" />
          <h3 className="text-sm font-semibold text-slate-100">Ask the Match</h3>
        </div>
        <span className="text-[10px] font-medium text-indigo-300 bg-indigo-500/15 border border-indigo-400/30 rounded-full px-2 py-0.5">
          Grounded AI + Voice
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submitQuestion(q)}
            className="rounded-full border border-slate-700 bg-slate-950/60 hover:border-indigo-400/60 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white transition"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, top scorer, wickets…"
          aria-label="Ask a question about the match"
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleVoiceInput}
          aria-label="Ask with voice"
          title="Voice Ask the Match"
          className={`inline-flex items-center justify-center rounded-xl border px-2.5 transition ${
            listening
              ? 'border-rose-400 bg-rose-500/20 text-rose-300 animate-pulse'
              : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:border-indigo-400'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          type="submit"
          disabled={loading}
          aria-label="Submit question"
          className="inline-flex items-center justify-center rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 px-3 text-white transition"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      {error && (
        <p role="alert" className="text-xs text-rose-300">
          {error}
        </p>
      )}

      {loading && (
        <p className="text-xs text-indigo-300 animate-pulse">Checking stored match data…</p>
      )}

      {!loading && answer && (
        <div
          role="status"
          className="rounded-xl border border-indigo-400/25 bg-slate-950/70 p-3 text-xs text-slate-100 leading-relaxed"
        >
          {answer}
        </div>
      )}
    </section>
  );
}

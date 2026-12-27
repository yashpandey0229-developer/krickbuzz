import React, { useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { apiRequest } from '../api';

const QUICK_QUESTIONS = ['Top scorer?', 'Best bowler?', 'Sixes so far?'];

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
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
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
      className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-sm space-y-3.5"
    >
      <h3 className="text-base font-extrabold text-[#0D1530] tracking-tight">
        Curious? Ask the match.
      </h3>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submitQuestion(q)}
            className="rounded-full border border-slate-200 bg-[#F8FAFD] hover:border-[#2546F0] hover:text-[#2546F0] px-3 py-1 text-[11px] font-semibold text-slate-600 transition"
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
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Type your question"
          aria-label="Ask a question about the match"
          className="flex-1 min-w-0 rounded-full border border-slate-200 bg-[#F8FAFD] px-4 py-2 text-xs text-[#0D1530] placeholder-slate-400 focus:border-[#2546F0] focus:bg-white focus:outline-none"
        />
        <button
          type="button"
          onClick={handleVoiceInput}
          aria-label="Ask with voice"
          title="Voice Ask the Match"
          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition ${
            listening
              ? 'border-rose-400 bg-rose-50 text-rose-600 animate-pulse'
              : 'border-slate-200 bg-[#F8FAFD] text-slate-500 hover:border-[#2546F0] hover:text-[#2546F0]'
          }`}
        >
          {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        </button>
        <button
          type="submit"
          disabled={loading}
          className="rounded-full bg-[#2546F0] hover:bg-[#1D3AD6] disabled:opacity-50 px-4 py-2 text-xs font-bold text-white transition shrink-0"
        >
          Ask
        </button>
      </form>

      {error && (
        <p role="alert" className="text-xs text-rose-600">
          {error}
        </p>
      )}

      {loading && (
        <p className="text-xs text-[#2546F0] animate-pulse">Checking stored match data…</p>
      )}

      {!loading && answer && (
        <div
          role="status"
          className="rounded-2xl bg-[#F4F6FB] border border-slate-200/80 p-3 text-xs text-[#0D1530] leading-relaxed"
        >
          {answer}
        </div>
      )}
    </section>
  );
}

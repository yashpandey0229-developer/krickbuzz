import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellRing, LogOut } from 'lucide-react';
import {
  apiRequest,
  getStoredUser,
  getStoredToken,
  clearAuth,
  cacheScorecard,
  loadCachedScorecard,
  urlBase64ToUint8Array,
} from './api';
import Scoreboard from './components/Scoreboard';
import BallFeed from './components/BallFeed';
import PredictionsPanel from './components/PredictionsPanel';
import FanChat from './components/FanChat';
import AskMatch from './components/AskMatch';
import AdminControls from './components/AdminControls';
import AuthModal from './components/AuthModal';

const MATCH_ID = 'demo';

export default function App() {
  const [user, setUser] = useState(() => getStoredUser());
  const [authOpen, setAuthOpen] = useState(false);

  const [scorecard, setScorecard] = useState(null);
  const [cachedAt, setCachedAt] = useState(null);
  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [myPredictions, setMyPredictions] = useState([]);
  const [messages, setMessages] = useState([]);
  const [summaries, setSummaries] = useState([]);

  const [wsState, setWsState] = useState('connecting');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [mobileTab, setMobileTab] = useState('live'); // live | scorecard | predict | chat

  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);

  const lastSeqRef = useRef(0);
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const reconnectAttemptRef = useRef(0);

  const loadMyPredictions = useCallback(async () => {
    if (!getStoredToken()) {
      setMyPredictions([]);
      return;
    }
    try {
      const data = await apiRequest(`/api/matches/${MATCH_ID}/predictions/me`);
      setMyPredictions(data.predictions || []);
    } catch {
      // ignore if token expired
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      const cached = loadCachedScorecard(MATCH_ID);
      if (cached && !cancelled) {
        setScorecard(cached.scorecard);
        setCachedAt(cached.savedAt);
      }

      try {
        const [matchData, ballsData, lbData, chatData] = await Promise.all([
          apiRequest(`/api/matches/${MATCH_ID}`),
          apiRequest(`/api/matches/${MATCH_ID}/balls?since=0`),
          apiRequest(`/api/matches/${MATCH_ID}/leaderboard`),
          apiRequest(`/api/matches/${MATCH_ID}/chat`),
        ]);
        if (cancelled) return;

        setScorecard(matchData.scorecard);
        setSummaries(matchData.summaries || []);
        cacheScorecard(MATCH_ID, matchData.scorecard);
        setIsOffline(false);

        const initialBalls = ballsData.balls || [];
        setBalls(initialBalls);
        if (initialBalls.length > 0) {
          lastSeqRef.current = Math.max(
            lastSeqRef.current,
            initialBalls[initialBalls.length - 1].seq
          );
        }
        setLeaderboard(lbData.leaderboard || []);
        setMessages(chatData.messages || []);
      } catch {
        if (!cancelled) setIsOffline(true);
      }
    }

    bootstrap();
    loadMyPredictions();

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [loadMyPredictions]);

  useEffect(() => {
    let unmounted = false;

    function connect() {
      if (unmounted) return;
      setWsState(reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const since = lastSeqRef.current;
      const wsUrl = `${proto}//${window.location.host}/ws?matchId=${MATCH_ID}&since=${since}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        reconnectAttemptRef.current = 0;
        setWsState('live');
        setIsOffline(false);
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'ball') {
          if (msg.seq > lastSeqRef.current) lastSeqRef.current = msg.seq;
          setBalls((prev) => {
            if (prev.some((b) => b.seq === msg.seq)) return prev;
            return [...prev, msg].sort((a, b) => a.seq - b.seq);
          });
        } else if (msg.type === 'commentary') {
          setBalls((prev) =>
            prev.map((b) => (b.seq === msg.seq ? { ...b, commentary: msg.commentary } : b))
          );
        } else if (msg.type === 'scorecard') {
          setScorecard(msg.scorecard);
          cacheScorecard(MATCH_ID, msg.scorecard);
        } else if (msg.type === 'leaderboard') {
          setLeaderboard(msg.leaderboard || []);
          if (msg.scoredOver) loadMyPredictions();
        } else if (msg.type === 'chat') {
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.message.id)) return prev;
            return [...prev, msg.message].slice(-100);
          });
        } else if (msg.type === 'innings_summary') {
          setSummaries((prev) => {
            if (prev.some((s) => s.innings === msg.innings)) return prev;
            return [...prev, { innings: msg.innings, summary: msg.summary, highlights: msg.highlights }];
          });
        } else if (msg.type === 'match_reset') {
          lastSeqRef.current = 0;
          setBalls([]);
          setSummaries([]);
          setMyPredictions([]);
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setWsState('reconnecting');
        const delay = Math.min(8000, 1000 * Math.pow(1.5, reconnectAttemptRef.current));
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        if (unmounted) return;
        setWsState('offline');
      };
    }

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [loadMyPredictions]);

  async function handleTogglePush() {
    if (pushEnabled) {
      setPushEnabled(false);
      return;
    }
    setPushLoading(true);
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator)) {
        alert('Push notifications are not supported in this browser.');
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return;

      const reg = await navigator.serviceWorker.ready;
      const keyData = await apiRequest(`/api/matches/${MATCH_ID}/push/key`);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
      });
      await apiRequest(`/api/matches/${MATCH_ID}/push/subscribe`, {
        method: 'POST',
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      setPushEnabled(true);
    } catch {
      if (Notification.permission === 'granted') setPushEnabled(true);
    } finally {
      setPushLoading(false);
    }
  }

  function handleLogout() {
    clearAuth();
    setUser(null);
    setMyPredictions([]);
  }

  const lastBall = balls.length > 0 ? balls[balls.length - 1] : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FB]">
      {/* Clean White Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="font-black tracking-tight text-lg sm:text-xl text-[#0D1530]">
              Krikbuzz <span className="text-[#2546F0]">Live</span>
            </span>
            <span
              role="status"
              title={`Connection: ${wsState}`}
              className={`h-2 w-2 rounded-full ${
                wsState === 'live'
                  ? 'bg-emerald-500 animate-live-dot'
                  : wsState === 'reconnecting'
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-rose-500'
              }`}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePush}
              disabled={pushLoading}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                pushEnabled
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              {pushEnabled ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
              <span>{pushEnabled ? 'Alerts on' : 'Wicket alerts'}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-xs font-bold text-[#0D1530] bg-[#F1F4FA] rounded-full px-3 py-1.5">
                  {user.name}
                  {user.role === 'admin' && (
                    <span className="ml-1.5 text-[10px] font-extrabold uppercase text-[#2546F0]">
                      Admin
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1 rounded-full bg-[#0D1530] hover:bg-slate-800 px-3.5 py-1.5 text-xs font-bold text-white transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="rounded-full bg-[#0D1530] hover:bg-slate-800 px-4 py-1.5 text-xs font-bold text-white transition"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
        <Scoreboard
          scorecard={scorecard}
          lastBall={lastBall}
          summaries={summaries}
          isOffline={isOffline}
          cachedAt={cachedAt}
        />

        <AdminControls matchId={MATCH_ID} user={user} />

        {/* Mobile Tab Switcher */}
        <nav
          aria-label="Match centre sections"
          className="grid grid-cols-4 gap-1 rounded-full bg-white border border-slate-200 p-1 lg:hidden shadow-sm"
        >
          {[
            { id: 'live', label: 'Live' },
            { id: 'scorecard', label: 'Scorecard' },
            { id: 'predict', label: 'Predict' },
            { id: 'chat', label: 'Chat' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMobileTab(t.id)}
              className={`rounded-full py-2 text-xs font-bold transition ${
                mobileTab === t.id
                  ? 'bg-[#0D1530] text-white'
                  : 'text-slate-500 hover:text-[#0D1530]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {/* Main 2-Column Desktop Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Commentary & Scorecard */}
          <div
            className={`lg:col-span-7 xl:col-span-8 ${
              mobileTab === 'live' || mobileTab === 'scorecard' ? 'block' : 'hidden lg:block'
            }`}
          >
            <BallFeed
              balls={balls}
              scorecard={scorecard}
              forceTab={
                typeof window !== 'undefined' && window.innerWidth < 1024
                  ? mobileTab === 'scorecard'
                    ? 'scorecard'
                    : 'commentary'
                  : null
              }
            />
          </div>

          {/* Right: Dark Predict Card + Ask Match + Fan Chat */}
          <div
            className={`lg:col-span-5 xl:col-span-4 space-y-5 ${
              mobileTab === 'predict' || mobileTab === 'chat' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className={mobileTab === 'chat' ? 'hidden lg:block' : 'block'}>
              <PredictionsPanel
                matchId={MATCH_ID}
                scorecard={scorecard}
                user={user}
                leaderboard={leaderboard}
                myPredictions={myPredictions}
                onPredictionSaved={loadMyPredictions}
                onRequireAuth={() => setAuthOpen(true)}
              />
            </div>

            <div className={mobileTab === 'chat' ? 'hidden lg:block' : 'block'}>
              <AskMatch matchId={MATCH_ID} />
            </div>

            <div className={mobileTab === 'predict' ? 'hidden lg:block' : 'block'}>
              <FanChat
                matchId={MATCH_ID}
                messages={messages}
                user={user}
                onRequireAuth={() => setAuthOpen(true)}
              />
            </div>
          </div>
        </div>
      </main>

      <footer className="py-6 text-center text-xs text-slate-400">
        Krikbuzz Live · Real-time cricket match centre with grounded AI commentary &amp; Q&amp;A
      </footer>

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(u) => {
          setUser(u);
          loadMyPredictions();
        }}
      />
    </div>
  );
}

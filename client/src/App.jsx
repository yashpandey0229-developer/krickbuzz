import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff, RefreshCw, LogOut, User, Activity } from 'lucide-react';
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

  const [wsState, setWsState] = useState('connecting'); // connecting | live | reconnecting | offline
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [mobileTab, setMobileTab] = useState('feed'); // feed | predict | chat | ask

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

  // Load initial snapshot + offline fallback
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
        if (!cancelled) {
          setIsOffline(true);
        }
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

  // WebSocket hub with automatic reconnect & seq-based replay (never misses a ball)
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
          if (msg.seq > lastSeqRef.current) {
            lastSeqRef.current = msg.seq;
          }
          setBalls((prev) => {
            if (prev.some((b) => b.seq === msg.seq)) return prev;
            return [...prev, msg].sort((a, b) => a.seq - b.seq);
          });
        } else if (msg.type === 'commentary') {
          setBalls((prev) =>
            prev.map((b) =>
              b.seq === msg.seq ? { ...b, commentary: msg.commentary } : b
            )
          );
        } else if (msg.type === 'scorecard') {
          setScorecard(msg.scorecard);
          cacheScorecard(MATCH_ID, msg.scorecard);
        } else if (msg.type === 'leaderboard') {
          setLeaderboard(msg.leaderboard || []);
          if (msg.scoredOver) {
            loadMyPredictions();
          }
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
      // Fallback: browser notification permission granted even if push service unavailable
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

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090d16]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center shadow-lg shadow-rose-900/30">
              <Activity className="h-4 w-4 text-white" />
            </div>
            <div>
              <span className="font-extrabold tracking-tight text-white text-sm sm:text-base">
                Krikbuzz<span className="text-emerald-400"> Live</span>
              </span>
              <span className="hidden sm:inline text-[11px] text-slate-400 ml-2">
                Real-time AI Match Centre
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* WebSocket Status Pill */}
            <span
              role="status"
              aria-label={`Connection status: ${wsState}`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                wsState === 'live'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : wsState === 'reconnecting'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              {wsState === 'live' ? (
                <Wifi className="h-3 w-3" />
              ) : wsState === 'reconnecting' ? (
                <RefreshCw className="h-3 w-3 animate-spin" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              <span className="capitalize">{wsState}</span>
            </span>

            {/* Auth Button */}
            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-300 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1">
                  <User className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{user.name}</span>
                  {user.role === 'admin' && (
                    <span className="text-[10px] font-bold uppercase text-emerald-400">
                      Admin
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-4 sm:py-6 space-y-4 sm:space-y-5">
        <Scoreboard
          scorecard={scorecard}
          summaries={summaries}
          isOffline={isOffline}
          cachedAt={cachedAt}
          pushEnabled={pushEnabled}
          pushLoading={pushLoading}
          onTogglePush={handleTogglePush}
        />

        <AdminControls matchId={MATCH_ID} user={user} />

        {/* Mobile Tabs */}
        <nav
          aria-label="Match centre sections"
          className="grid grid-cols-4 gap-1 rounded-xl border border-slate-800 bg-slate-900/90 p-1 lg:hidden"
        >
          {[
            { id: 'feed', label: 'Feed' },
            { id: 'predict', label: 'Predict' },
            { id: 'chat', label: 'Chat' },
            { id: 'ask', label: 'Ask AI' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMobileTab(t.id)}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mobileTab === t.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {/* Desktop 3-column grid / Mobile tabbed view */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
          {/* Left: Ball-by-ball commentary */}
          <div className={`lg:col-span-5 ${mobileTab === 'feed' ? 'block' : 'hidden lg:block'}`}>
            <BallFeed balls={balls} />
          </div>

          {/* Middle: Predictions + Leaderboard + Ask the Match */}
          <div
            className={`lg:col-span-4 space-y-4 ${
              mobileTab === 'predict' || mobileTab === 'ask' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className={mobileTab === 'ask' ? 'hidden lg:block' : 'block'}>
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
            <div className={mobileTab === 'predict' ? 'hidden lg:block' : 'block'}>
              <AskMatch matchId={MATCH_ID} />
            </div>
          </div>

          {/* Right: Moderated Fan Chat */}
          <div className={`lg:col-span-3 ${mobileTab === 'chat' ? 'block' : 'hidden lg:block'}`}>
            <FanChat
              matchId={MATCH_ID}
              messages={messages}
              user={user}
              onRequireAuth={() => setAuthOpen(true)}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-800/60 py-4 text-center text-[11px] text-slate-500">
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

import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Check,
  Copy,
  LogOut,
  Play,
  RotateCcw,
  Send,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Waves
} from 'lucide-react';
import { getSinkingFloorPeerManager } from '../services/sinkingFloorPeerService.js';
import { HostPasscodeModal, isHostUnlocked } from '../components/PasswordGate.jsx';

export function SinkingFloorGame() {
  const { initialRoom: routeRoom } = useParams();
  const [searchParams] = useSearchParams();
  const initialRoom = routeRoom || searchParams.get('room') || '';
  const navigate = useNavigate();

  const [playerName, setPlayerName] = useState(() => {
    if (initialRoom) return '';
    return sessionStorage.getItem('cc_player_name') || localStorage.getItem('matinik_player_name') || '';
  });
  const [maxPlayers, setMaxPlayers] = useState(6);
  const [roundDurationSec, setRoundDurationSec] = useState(20);
  const [joinInputCode, setJoinInputCode] = useState(initialRoom || '');

  const [onlineStatus, setOnlineStatus] = useState('idle'); // 'idle' | 'creating' | 'joining' | 'connected'
  const [onlineMessage, setOnlineMessage] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showPassModal, setShowPassModal] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  // Live Match State
  const [gameState, setGameState] = useState('LOBBY'); // 'LOBBY' | 'TYPING' | 'REVEAL' | 'FINISHED'
  const [roomCode, setRoomCode] = useState(initialRoom || '');
  const [myPlayerId, setMyPlayerId] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(0);
  const [roundEndTime, setRoundEndTime] = useState(0);
  const [timeLeftSec, setTimeLeftSec] = useState(0);
  const [category, setCategory] = useState(null);
  const [waterLevel, setWaterLevel] = useState(0);
  const [winner, setWinner] = useState(null);
  const [messages, setMessages] = useState([]);

  // Input & Validation Feedback
  const [answerInput, setAnswerInput] = useState('');
  const [feedback, setFeedback] = useState(null); // { accepted, reason, word, height }
  const [chatInput, setChatInput] = useState('');

  const peerManagerRef = useRef(null);
  const audioRef = useRef(null);
  const chatBottomRef = useRef(null);
  const prevStateRef = useRef('LOBBY');

  const playTone = (freq, durSec, vol, type = 'triangle', delay = 0) => {
    if (!soundOn) return;
    try {
      if (!audioRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        audioRef.current = new AudioCtx();
      }
      const ctx = audioRef.current;
      if (ctx.state === 'suspended') ctx.resume();
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + durSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + durSec + 0.02);
    } catch (e) {}
  };

  const getPeerManager = () => {
    if (!peerManagerRef.current) {
      const pm = getSinkingFloorPeerManager();

      pm.onPlayersUpdate = (updated) => {
        setPlayers([...updated]);
      };

      pm.onStateUpdate = (state) => {
        setGameState(state.gameState);
        setRoomCode(state.roomCode);
        setPlayers([...(state.players || [])]);
        setMyPlayerId(state.playerId);
        setIsHost(state.isHost);
        setRound(state.round || 0);
        setRoundDurationSec(state.roundDurationSec || 20);
        setRoundEndTime(state.roundEndTime || 0);
        setCategory(state.category || null);
        setWaterLevel(state.waterLevel || 0);
        setWinner(state.winner || null);
        setMessages([...(state.messages || [])]);

        if (state.gameState === 'TYPING' && prevStateRef.current !== 'TYPING') {
          setAnswerInput('');
          setFeedback(null);
        }
        prevStateRef.current = state.gameState;
      };

      pm.onAnswerFeedback = (fb) => {
        setFeedback(fb);
        if (fb.accepted) {
          playTone(660, 0.14, 0.18, 'triangle', 0);
          playTone(880, 0.2, 0.18, 'triangle', 0.09);
        } else {
          playTone(220, 0.18, 0.2, 'sawtooth', 0);
        }
      };

      pm.onToast = (msg) => {
        setOnlineMessage(msg);
        setTimeout(() => setOnlineMessage(''), 4000);
      };

      pm.onError = (err) => {
        setOnlineMessage(typeof err === 'string' ? err : err.message || 'Connection error.');
      };

      peerManagerRef.current = pm;
    }
    return peerManagerRef.current;
  };

  // Countdown tick during TYPING
  useEffect(() => {
    if (gameState !== 'TYPING' || !roundEndTime) {
      setTimeLeftSec(0);
      return;
    }
    const update = () => {
      const remaining = Math.max(0, Math.ceil((roundEndTime - Date.now()) / 1000));
      setTimeLeftSec(remaining);
    };
    update();
    const interval = setInterval(update, 250);
    return () => clearInterval(interval);
  }, [gameState, roundEndTime]);

  // Splash sound on REVEAL if someone sank
  useEffect(() => {
    if (gameState === 'REVEAL' && players.some((p) => p.justSank)) {
      playTone(260, 0.25, 0.22, 'sine', 0);
      playTone(150, 0.35, 0.22, 'triangle', 0.12);
    }
  }, [gameState]);

  // Confetti + fanfare on win
  useEffect(() => {
    if (gameState === 'FINISHED' && winner) {
      playTone(523, 0.25, 0.2, 'triangle', 0);
      playTone(659, 0.25, 0.2, 'triangle', 0.12);
      playTone(784, 0.45, 0.22, 'triangle', 0.24);
      try {
        confetti({ particleCount: 140, spread: 90, origin: { y: 0.5 } });
      } catch (e) {}
    }
  }, [gameState, winner]);

  // Auto-scroll chat
  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (peerManagerRef.current) {
        peerManagerRef.current.leaveRoom();
      }
      if (audioRef.current) {
        try { audioRef.current.close(); } catch (e) {}
      }
    };
  }, []);

  const executeCreateRoom = async () => {
    const finalName = playerName.trim() || 'Ace';
    sessionStorage.setItem('cc_player_name', finalName);
    setPlayerName(finalName);

    setOnlineStatus('creating');
    const pm = getPeerManager();

    try {
      const res = await pm.createRoom({ name: finalName, maxPlayers, roundDurationSec });
      setRoomCode(res.roomCode);
      setMyPlayerId(res.playerId);
      setPlayers([...(res.players || [])]);
      setIsHost(true);
      setOnlineStatus('connected');
      navigate(`/sinking-floor/${res.roomCode}`, { replace: true });
    } catch (err) {
      setOnlineStatus('idle');
      setOnlineMessage(err.message || 'Failed to create room.');
    }
  };

  const handleHostClick = () => {
    if (isHostUnlocked()) {
      executeCreateRoom();
    } else {
      setShowPassModal(true);
    }
  };

  const handleJoinRoom = async (codeToJoin) => {
    const cleanCode = (codeToJoin || joinInputCode || '').trim().toUpperCase();
    if (!cleanCode) {
      setOnlineMessage('Please enter a room code.');
      return;
    }
    const finalName = playerName.trim() || 'Ace';
    sessionStorage.setItem('cc_player_name', finalName);
    setPlayerName(finalName);

    setOnlineStatus('joining');
    const pm = getPeerManager();

    try {
      const res = await pm.joinRoom({ roomCode: cleanCode, name: finalName });
      setRoomCode(res.roomCode);
      setMyPlayerId(res.playerId);
      setPlayers([...(pm.players || [])]);
      setIsHost(false);
      setOnlineStatus('connected');
      navigate(`/sinking-floor/${res.roomCode}`, { replace: true });
    } catch (err) {
      setOnlineStatus('idle');
      setOnlineMessage(err.message || 'Failed to join room.');
    }
  };

  const handleLeaveRoom = () => {
    if (peerManagerRef.current) {
      peerManagerRef.current.leaveRoom();
    }
    setOnlineStatus('idle');
    setGameState('LOBBY');
    setPlayers([]);
    setRoomCode('');
    navigate('/sinking-floor', { replace: true });
  };

  const handleSubmitAnswer = (e) => {
    e.preventDefault();
    if (!answerInput.trim() || gameState !== 'TYPING') return;
    const pm = getPeerManager();
    pm.submitAnswer(answerInput.trim());
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const pm = getPeerManager();
    pm.sendChatMessage(chatInput.trim());
    setChatInput('');
  };

  const handleCopyCode = () => {
    if (!roomCode) return;
    navigator.clipboard.writeText(roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyInviteLink = () => {
    if (!roomCode) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#/sinking-floor/${roomCode}`;
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const myPlayer = players.find((p) => p.id === myPlayerId);
  const amAlive = myPlayer ? myPlayer.alive : true;
  const maxTowerHeight = Math.max(12, waterLevel + 4, ...players.map((p) => p.totalHeight || 0));

  return (
    <div style={{ width: '100%', maxWidth: '980px', margin: '0 auto', textAlign: 'center' }}>
      {/* Header Nav */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', padding: '0 0.5rem' }}>
        <Link to="/" className="btn-subtle" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.88rem' }}>
          <ArrowLeft size={16} />
          <span>Back to Hub</span>
        </Link>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="btn-subtle"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.84rem' }}
          >
            {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span>{soundOn ? 'Sound On' : 'Sound Off'}</span>
          </button>
          {onlineStatus === 'connected' && (
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="btn-subtle"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#DC2626', fontSize: '0.84rem' }}
            >
              <LogOut size={15} />
              <span>Leave</span>
            </button>
          )}
        </div>
      </div>

      {/* Title */}
      <div style={{ marginBottom: '1.25rem' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            backgroundColor: '#E0F2FE',
            color: '#0284C7',
            padding: '0.35rem 1rem',
            borderRadius: 'var(--radius-pill)',
            fontSize: '0.82rem',
            fontWeight: 700,
            marginBottom: '0.6rem'
          }}
        >
          <Waves size={16} />
          <span>Type the Longest Answer or Sink!</span>
        </div>
        <h1 style={{ fontSize: '2.35rem', fontWeight: 900, marginBottom: '0.2rem' }}>🌊 Sinking Floor ni Les</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>
          Instant elimination! Validated category words build your tower — shortest word sinks!
        </p>
      </div>

      {onlineMessage && (
        <div
          style={{
            maxWidth: '520px',
            margin: '0 auto 1rem',
            padding: '0.65rem 1rem',
            backgroundColor: '#FEF2F2',
            border: '1.5px solid #FCA5A5',
            color: '#B91C1C',
            borderRadius: 'var(--radius-md)',
            fontWeight: 700,
            fontSize: '0.88rem'
          }}
        >
          {onlineMessage}
        </div>
      )}

      {/* LANDING: CREATE OR JOIN */}
      {onlineStatus !== 'connected' && (
        <div className="panel" style={{ maxWidth: '500px', margin: '0 auto', padding: '1.75rem', textAlign: 'left' }}>
          <div style={{ marginBottom: '1.1rem' }}>
            <label style={{ display: 'block', fontWeight: 700, marginBottom: '0.4rem', fontSize: '0.9rem' }}>
              Your Nickname
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Ace"
              maxLength={20}
              style={{
                width: '100%',
                padding: '0.75rem 0.9rem',
                borderRadius: 'var(--radius-md)',
                border: '1.5px solid var(--accent-border)',
                fontSize: '1rem',
                fontWeight: 600,
                boxSizing: 'border-box'
              }}
            />
          </div>

          {!initialRoom && (
            <>
              <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontWeight: 700, marginBottom: '0.35rem', fontSize: '0.82rem' }}>
                    Max Players
                  </label>
                  <select
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: 'var(--radius-md)', border: '1.5px solid var(--accent-border)', fontWeight: 700 }}
                  >
                    {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>{n} Players</option>
                    ))}
                  </select>
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontWeight: 700, marginBottom: '0.35rem', fontSize: '0.82rem' }}>
                    Round Timer
                  </label>
                  <select
                    value={roundDurationSec}
                    onChange={(e) => setRoundDurationSec(Number(e.target.value))}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: 'var(--radius-md)', border: '1.5px solid var(--accent-border)', fontWeight: 700 }}
                  >
                    <option value={15}>15 seconds</option>
                    <option value={20}>20 seconds</option>
                    <option value={30}>30 seconds</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={handleHostClick}
                disabled={onlineStatus === 'creating'}
                className="btn btn-primary btn-block"
                style={{ padding: '0.9rem', fontSize: '1rem', fontWeight: 800, backgroundColor: '#0284C7', borderColor: '#0284C7' }}
              >
                {onlineStatus === 'creating' ? 'Creating Room...' : '🌊 Host Sinking Floor Room'}
              </button>

              <div style={{ textAlign: 'center', margin: '1rem 0', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                — OR JOIN WITH CODE —
              </div>
            </>
          )}

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              type="text"
              value={joinInputCode}
              onChange={(e) => setJoinInputCode(e.target.value.toUpperCase())}
              placeholder="ROOM CODE"
              maxLength={8}
              style={{
                flex: 1,
                padding: '0.75rem',
                borderRadius: 'var(--radius-md)',
                border: '1.5px solid var(--accent-border)',
                fontFamily: 'monospace',
                fontSize: '1rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                textAlign: 'center'
              }}
            />
            <button
              type="button"
              onClick={() => handleJoinRoom()}
              disabled={onlineStatus === 'joining'}
              className="btn btn-secondary"
              style={{ padding: '0.75rem 1.35rem', fontWeight: 800 }}
            >
              {onlineStatus === 'joining' ? 'Joining...' : 'Join'}
            </button>
          </div>
        </div>
      )}

      {/* CONNECTED: LOBBY / GAME / FINISHED */}
      {onlineStatus === 'connected' && (
        <div className="panel" style={{ maxWidth: '900px', margin: '0 auto', padding: '1.5rem' }}>
          {/* LOBBY */}
          {gameState === 'LOBBY' && (
            <div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>ROOM CODE</div>
              <div style={{ fontSize: '2.8rem', fontWeight: 900, letterSpacing: '0.2em', color: '#0284C7', fontFamily: 'monospace' }}>
                {roomCode}
              </div>

              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', margin: '1rem 0 1.5rem', flexWrap: 'wrap' }}>
                <button type="button" onClick={handleCopyCode} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem', fontWeight: 700 }}>
                  <Copy size={14} />
                  <span>{copiedCode ? 'Code Copied!' : 'Copy Code'}</span>
                </button>
                <button type="button" onClick={handleCopyInviteLink} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem', fontWeight: 700 }}>
                  <Check size={14} />
                  <span>{copiedLink ? 'Link Copied!' : 'Copy Link'}</span>
                </button>
              </div>

              <div style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 700, marginBottom: '0.75rem' }}>
                  <span>
                    <Users size={16} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                    Players ({players.length} / {maxPlayers})
                  </span>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>⏱️ {roundDurationSec}s per round</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem' }}>
                  {players.map((p) => (
                    <div
                      key={p.id}
                      style={{
                        padding: '0.85rem',
                        background: p.id === myPlayerId ? '#E0F2FE' : 'var(--bg-canvas)',
                        border: `1.5px solid ${p.id === myPlayerId ? '#0284C7' : 'var(--accent-border)'}`,
                        borderRadius: 'var(--radius-md)'
                      }}
                    >
                      <div style={{ fontSize: '1.3rem', marginBottom: '0.25rem' }}>{p.isHost ? '👑' : '🧑'}</div>
                      <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{p.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{p.isHost ? 'Host' : 'Ready'}</div>
                    </div>
                  ))}
                </div>
              </div>

              {isHost ? (
                <button
                  type="button"
                  onClick={() => getPeerManager().hostStartGame()}
                  disabled={players.length < 2}
                  className="btn btn-primary btn-block"
                  style={{ padding: '1rem', fontSize: '1.05rem', fontWeight: 800, backgroundColor: '#0284C7', borderColor: '#0284C7' }}
                >
                  <Play size={18} />
                  <span>{players.length < 2 ? 'WAITING FOR AT LEAST 2 PLAYERS...' : 'START SINKING FLOOR'}</span>
                </button>
              ) : (
                <div style={{ padding: '1rem', background: 'var(--bg-canvas)', borderRadius: 'var(--radius-md)', color: 'var(--text-muted)', fontWeight: 600 }}>
                  Waiting for Host to start the match...
                </div>
              )}
            </div>
          )}

          {/* ACTIVE GAME: TYPING OR REVEAL */}
          {(gameState === 'TYPING' || gameState === 'REVEAL') && (
            <div>
              {/* Round & Category Prompt */}
              <div
                style={{
                  background: 'linear-gradient(135deg, #0F172A, #1E293B)',
                  color: '#FFF',
                  borderRadius: 'var(--radius-lg)',
                  padding: '1rem 1.25rem',
                  marginBottom: '1rem',
                  border: '2px solid #38BDF8',
                  boxShadow: '0 8px 24px rgba(2, 132, 199, 0.25)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', fontWeight: 800, color: '#7DD3FC', marginBottom: '0.35rem' }}>
                  <span>ROUND {round} • {category?.label?.toUpperCase()} • 🌊 WATER: {waterLevel}F</span>
                  {gameState === 'TYPING' ? (
                    <span style={{ color: timeLeftSec <= 5 ? '#FCA5A5' : '#FDE047', fontSize: '1rem' }}>
                      ⏱️ {timeLeftSec}s
                    </span>
                  ) : (
                    <span style={{ color: '#38BDF8' }}>🌊 WATER AT {waterLevel} FLOORS!</span>
                  )}
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 900 }}>
                  {category?.icon} {category?.prompt}
                </div>
                {gameState === 'TYPING' && (
                  <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.15)', borderRadius: '99px', marginTop: '0.75rem', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.min(100, (timeLeftSec / roundDurationSec) * 100)}%`,
                        background: timeLeftSec <= 5 ? '#EF4444' : '#38BDF8',
                        transition: 'width 0.25s linear'
                      }}
                    />
                  </div>
                )}
              </div>

              {/* 3D ROUND FLOOR & BLOCK TOWERS ARENA (Roblox Text or Die Style) */}
              <style>{`
                @keyframes sfWaveSlide {
                  0% { transform: translateX(0); }
                  100% { transform: translateX(-50%); }
                }
                @keyframes sfShimmer {
                  0%, 100% { opacity: 0.45; transform: scaleX(1); }
                  50% { opacity: 0.8; transform: scaleX(1.03); }
                }
              `}</style>
              <div
                style={{
                  position: 'relative',
                  height: '390px',
                  borderRadius: 'var(--radius-lg)',
                  background: 'radial-gradient(circle at 50% 22%, #0284C7 0%, #075985 45%, #082F49 100%)',
                  border: '2px solid #38BDF8',
                  boxShadow: 'inset 0 -24px 50px rgba(2, 6, 23, 0.7), 0 12px 30px rgba(2, 132, 199, 0.28)',
                  overflow: 'hidden',
                  perspective: '950px',
                  marginBottom: '1rem'
                }}
              >
                {/* 3D Round Circular Arena Floor */}
                <div
                  style={{
                    position: 'absolute',
                    left: '50%',
                    bottom: '18px',
                    transform: 'translateX(-50%)',
                    width: 'min(92%, 680px)',
                    height: '132px',
                    borderRadius: '50%',
                    background:
                      'radial-gradient(ellipse at center, #1E293B 0%, #0F172A 65%, #075985 100%)',
                    border: '4px solid #38BDF8',
                    boxShadow:
                      '0 12px 0 #082F49, 0 24px 40px rgba(0, 0, 0, 0.75), inset 0 0 24px rgba(56, 189, 248, 0.3)',
                    zIndex: 1,
                    pointerEvents: 'none'
                  }}
                >
                  {/* Concentric Round Floor Rings */}
                  <div
                    style={{
                      position: 'absolute',
                      inset: '14px 36px',
                      borderRadius: '50%',
                      border: '1.5px dashed rgba(186, 230, 253, 0.3)'
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: '34px 96px',
                      borderRadius: '50%',
                      border: '1.5px solid rgba(186, 230, 253, 0.2)'
                    }}
                  />
                </div>

                {/* 3D Crystal-Clear Translucent Rising Water (See-Through Over Bricks) */}
                {(() => {
                  const brickH = Math.max(11, Math.min(18, Math.floor(185 / Math.max(10, maxTowerHeight))));
                  const waterRisePx = waterLevel > 0 ? Math.min(220, waterLevel * brickH) : 0;
                  const poolBasePx = 104; // aligns water surface with the center of the round floor
                  return (
                    <>
                      <div
                        style={{
                          position: 'absolute',
                          left: '50%',
                          bottom: '18px',
                          transform: 'translateX(-50%)',
                          width: 'min(91%, 672px)',
                          height: `${poolBasePx + waterRisePx}px`,
                          borderRadius: '50% / 58px',
                          background:
                            'linear-gradient(180deg, rgba(125, 211, 252, 0.24) 0%, rgba(14, 165, 233, 0.34) 55%, rgba(3, 105, 161, 0.52) 100%)',
                          boxShadow:
                            'inset 0 10px 24px rgba(224, 242, 254, 0.35), 0 0 20px rgba(56, 189, 248, 0.25)',
                          transition: 'height 1.1s cubic-bezier(0.22, 1, 0.36, 1)',
                          overflow: 'hidden',
                          zIndex: 25,
                          pointerEvents: 'none'
                        }}
                      >
                        {/* Top Elliptical Rippling Water Surface */}
                        <div
                          style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            right: 0,
                            height: '112px',
                            borderRadius: '50%',
                            background:
                              'radial-gradient(ellipse at center, rgba(224, 242, 254, 0.32) 0%, rgba(56, 189, 248, 0.18) 65%, rgba(14, 165, 233, 0.28) 100%)',
                            borderTop: '2.5px solid rgba(224, 242, 254, 0.85)',
                            borderBottom: '1.5px solid rgba(186, 230, 253, 0.45)',
                            animation: 'sfShimmer 3.2s ease-in-out infinite'
                          }}
                        />

                        {/* Animated SVG Wave Crest */}
                        <svg
                          viewBox="0 0 1200 40"
                          preserveAspectRatio="none"
                          style={{
                            position: 'absolute',
                            top: '44px',
                            left: 0,
                            width: '200%',
                            height: '20px',
                            opacity: 0.65,
                            animation: 'sfWaveSlide 4s linear infinite'
                          }}
                        >
                          <path
                            d="M0,20 Q75,5 150,20 T300,20 T450,20 T600,20 T750,20 T900,20 T1050,20 T1200,20"
                            fill="none"
                            stroke="#E0F2FE"
                            strokeWidth="3"
                          />
                        </svg>
                      </div>

                      {waterLevel > 0 && (
                        <div
                          style={{
                            position: 'absolute',
                            top: '12px',
                            right: '14px',
                            fontSize: '0.78rem',
                            fontWeight: 900,
                            color: '#E0F2FE',
                            background: 'rgba(15, 23, 42, 0.78)',
                            padding: '0.25rem 0.7rem',
                            borderRadius: '99px',
                            border: '1.5px solid rgba(186, 230, 253, 0.55)',
                            zIndex: 40
                          }}
                        >
                          🌊 Water Level: {waterLevel}F
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* 3D Player Towers Seated Around the Round Floor */}
                {players.map((p, idx) => {
                  // Offset angle so 2+ players never line up at x=50% and block each other
                  const angleOffset = players.length === 2 ? Math.PI : Math.PI * 0.72;
                  const angle = (idx / Math.max(1, players.length)) * Math.PI * 2 + angleOffset;
                  const xPercent = 50 + Math.cos(angle) * 34;
                  const bottomPx = 46 + (1 - Math.sin(angle)) * 28;
                  const depthZ = Math.round((Math.sin(angle) + 2) * 8);

                  // Current round letters (own locked-in letters during TYPING, or revealed letters on REVEAL)
                  const currentRoundLetters =
                    gameState === 'TYPING' && p.id === myPlayerId && feedback?.accepted
                      ? feedback.word.toUpperCase().replace(/[^A-Z0-9]/g, '').split('')
                      : gameState === 'REVEAL'
                        ? p.letterHistory || []
                        : [];
                  const previousBaseFloors =
                    gameState === 'REVEAL'
                      ? Math.max(0, (p.totalHeight || 0) - currentRoundLetters.length)
                      : p.totalHeight || 0;
                  const effectiveHeight = previousBaseFloors + currentRoundLetters.length;
                  const brickHeight = Math.max(11, Math.min(18, Math.floor(185 / Math.max(10, maxTowerHeight))));
                  const basePx = previousBaseFloors * brickHeight;
                  const lettersPx = currentRoundLetters.length * brickHeight;
                  const towerPx = Math.max(16, basePx + lettersPx);
                  const topColor = p.justSank ? '#F87171' : p.alive ? '#FCD34D' : '#64748B';
                  const brickBg = p.justSank
                    ? 'linear-gradient(180deg, #EF4444, #DC2626)'
                    : p.alive
                      ? 'linear-gradient(180deg, #FBBF24, #D97706)'
                      : 'linear-gradient(180deg, #475569, #334155)';
                  const baseBg = p.justSank
                    ? 'linear-gradient(180deg, #DC2626, #991B1B)'
                    : p.alive
                      ? 'linear-gradient(180deg, #D97706, #92400E)'
                      : 'linear-gradient(180deg, #475569, #334155)';
                  const sideColor = p.justSank ? '#991B1B' : p.alive ? '#92400E' : '#1E293B';

                  return (
                    <div
                      key={p.id}
                      style={{
                        position: 'absolute',
                        left: `${xPercent}%`,
                        bottom: `${bottomPx}px`,
                        transform: 'translateX(-50%)',
                        zIndex: depthZ,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        width: '86px',
                        opacity: !p.alive && !p.justSank ? 0.55 : 1,
                        transition: 'all 0.5s ease'
                      }}
                    >
                      {/* Word / Status Pill */}
                      <div
                        style={{
                          marginBottom: '4px',
                          padding: '0.18rem 0.5rem',
                          borderRadius: '10px',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          background: p.justSank
                            ? '#DC2626'
                            : p.alive
                              ? 'rgba(15, 23, 42, 0.92)'
                              : '#475569',
                          color: '#FFF',
                          border: p.id === myPlayerId ? '1.5px solid #FDE047' : '1px solid rgba(255,255,255,0.25)',
                          boxShadow: '0 4px 10px rgba(0,0,0,0.4)',
                          maxWidth: '110px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {gameState === 'TYPING'
                          ? !p.alive
                            ? '💀 OUT'
                            : p.hasSubmitted
                              ? `✅ Ready (${effectiveHeight}F)`
                              : `✏️ Typing (${effectiveHeight}F)`
                          : p.justSank
                            ? `💦 ${p.lastWord} (+${p.lastHeight})`
                            : p.alive
                              ? `${p.lastWord} (+${p.lastHeight})`
                              : '💀 SANK'}
                      </div>

                      {/* Avatar + Name */}
                      <div style={{ fontSize: '1.45rem', lineHeight: 1, filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.6))' }}>
                        {p.alive ? (p.isHost ? '👑' : '🧑') : '🫧'}
                      </div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#FFF', textShadow: '0 1px 4px rgba(0,0,0,0.9)', marginBottom: '5px' }}>
                        {p.name}
                      </div>

                      {/* 3D Extruded Pillar with Per-Letter Bricks */}
                      <div
                        style={{
                          position: 'relative',
                          width: '48px',
                          height: `${towerPx}px`,
                          transition: 'height 0.9s cubic-bezier(0.22, 1, 0.36, 1)'
                        }}
                      >
                        {/* 3D Top Platform Cap */}
                        <div
                          style={{
                            position: 'absolute',
                            top: '-8px',
                            left: '5px',
                            width: '48px',
                            height: '10px',
                            background: topColor,
                            transform: 'skewX(-45deg)',
                            border: '1.5px solid rgba(255,255,255,0.65)',
                            boxSizing: 'border-box',
                            zIndex: 2
                          }}
                        />
                        {/* 3D Front Face (Current Round Letter Bricks on Top of Clean Base) */}
                        <div
                          style={{
                            position: 'relative',
                            width: '48px',
                            height: '100%',
                            background: effectiveHeight === 0 ? brickBg : 'transparent',
                            border: effectiveHeight === 0 ? '1.5px solid rgba(255,255,255,0.5)' : 'none',
                            borderBottom: 'none',
                            boxSizing: 'border-box',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'flex-end',
                            overflow: 'hidden',
                            boxShadow: '0 10px 18px rgba(0,0,0,0.5)',
                            zIndex: 2
                          }}
                        >
                          {currentRoundLetters.map((ch, bIdx) => (
                            <div
                              key={`${p.id}-b-${bIdx}`}
                              style={{
                                height: `${brickHeight}px`,
                                width: '100%',
                                background: brickBg,
                                borderTop: '1px solid rgba(255,255,255,0.55)',
                                borderLeft: '1.5px solid rgba(255,255,255,0.45)',
                                borderRight: '1.5px solid rgba(255,255,255,0.35)',
                                borderBottom: '1px solid rgba(0,0,0,0.3)',
                                boxSizing: 'border-box',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#FFF',
                                fontWeight: 900,
                                fontSize: `${Math.max(9, brickHeight - 4)}px`,
                                lineHeight: 1,
                                textShadow: '0 1px 2px rgba(0,0,0,0.75)'
                              }}
                            >
                              {ch}
                            </div>
                          ))}
                          {previousBaseFloors > 0 && (
                            <div
                              style={{
                                height: `${basePx}px`,
                                width: '100%',
                                background: baseBg,
                                borderTop: '1px solid rgba(255,255,255,0.45)',
                                borderLeft: '1.5px solid rgba(255,255,255,0.4)',
                                borderRight: '1.5px solid rgba(255,255,255,0.3)',
                                boxSizing: 'border-box',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: 'rgba(255,255,255,0.85)',
                                fontWeight: 900,
                                fontSize: '0.68rem'
                              }}
                            >
                              {basePx >= 16 ? `${previousBaseFloors}F` : ''}
                            </div>
                          )}
                        </div>
                        {/* 3D Right Side Face */}
                        <div
                          style={{
                            position: 'absolute',
                            top: '-4px',
                            right: '-10px',
                            width: '10px',
                            height: '100%',
                            background: sideColor,
                            transform: 'skewY(-45deg)',
                            border: '1px solid rgba(0,0,0,0.35)',
                            boxSizing: 'border-box',
                            zIndex: 1
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* ANSWER INPUT BAR (Alive players during TYPING) */}
              {gameState === 'TYPING' && (
                <div style={{ marginBottom: '1rem' }}>
                  {!amAlive ? (
                    <div style={{ padding: '0.9rem', background: '#FEF2F2', border: '1.5px solid #FCA5A5', borderRadius: 'var(--radius-md)', color: '#B91C1C', fontWeight: 800 }}>
                      💦 You sank in Round {myPlayer?.eliminatedRound}! Watching the survivors...
                    </div>
                  ) : feedback?.accepted ? (
                    <div style={{ padding: '0.9rem', background: '#DCFCE7', border: '1.5px solid #86EFAC', borderRadius: 'var(--radius-md)', color: '#166534', fontWeight: 800 }}>
                      ✅ Locked in: <strong>{feedback.word}</strong> ({feedback.height} blocks high!) — Waiting for others...
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitAnswer} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        value={answerInput}
                        onChange={(e) => setAnswerInput(e.target.value)}
                        placeholder={`Type the longest ${category?.label?.toLowerCase() || 'word'}...`}
                        autoFocus
                        maxLength={40}
                        style={{
                          flex: '1 1 220px',
                          padding: '0.85rem 1rem',
                          borderRadius: 'var(--radius-md)',
                          border: `2px solid ${feedback && !feedback.accepted ? '#EF4444' : '#0284C7'}`,
                          fontSize: '1.05rem',
                          fontWeight: 700
                        }}
                      />
                      <button
                        type="submit"
                        disabled={!answerInput.trim()}
                        className="btn btn-primary"
                        style={{ padding: '0.85rem 1.5rem', fontWeight: 900, backgroundColor: '#0284C7', borderColor: '#0284C7' }}
                      >
                        BUILD ({answerInput.replace(/[^a-zA-Z0-9]/g, '').length})
                      </button>
                    </form>
                  )}
                  {feedback && !feedback.accepted && (
                    <div style={{ color: '#DC2626', fontWeight: 800, fontSize: '0.85rem', marginTop: '0.45rem' }}>
                      ❌ {feedback.reason}
                    </div>
                  )}
                </div>
              )}

              {gameState === 'REVEAL' && isHost && (
                <div style={{ marginBottom: '1rem' }}>
                  <button
                    type="button"
                    onClick={() => getPeerManager().hostNextRoundNow()}
                    className="btn btn-primary"
                    style={{ backgroundColor: '#0284C7', borderColor: '#0284C7', fontWeight: 800 }}
                  >
                    Next Round Now →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* FINISHED SCREEN */}
          {gameState === 'FINISHED' && (
            <div style={{ padding: '1.5rem 0' }}>
              <Trophy size={54} color="#F59E0B" style={{ marginBottom: '0.5rem' }} />
              <h2 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.25rem' }}>
                {winner ? `${winner.name} Survived the Flood!` : 'Match Finished!'}
              </h2>
              <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                {winner ? `Total tower height built: ${winner.totalHeight} blocks across ${round} rounds!` : 'Everyone sank!'}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxWidth: '420px', margin: '0 auto 1.5rem', textAlign: 'left' }}>
                {[...players]
                  .sort((a, b) => Number(b.alive) - Number(a.alive) || b.totalHeight - a.totalHeight)
                  .map((p, idx) => (
                    <div
                      key={p.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '0.65rem 1rem',
                        borderRadius: 'var(--radius-md)',
                        background: idx === 0 ? '#FEF3C7' : 'var(--bg-canvas)',
                        border: `1.5px solid ${idx === 0 ? '#F59E0B' : 'var(--accent-border)'}`,
                        fontWeight: 800
                      }}
                    >
                      <span>{idx === 0 ? '🏆' : '💀'} {p.name}</span>
                      <span>{p.totalHeight} blocks</span>
                    </div>
                  ))}
              </div>

              {isHost ? (
                <button
                  type="button"
                  onClick={() => getPeerManager().hostStartGame()}
                  className="btn btn-primary"
                  style={{ padding: '0.85rem 2rem', fontWeight: 800, backgroundColor: '#0284C7', borderColor: '#0284C7' }}
                >
                  <RotateCcw size={18} />
                  <span>Play Again</span>
                </button>
              ) : (
                <div style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Waiting for Host to start a rematch...</div>
              )}
            </div>
          )}

          {/* LIVE CHAT BOX */}
          <div style={{ marginTop: '1.25rem', borderTop: '1.5px solid var(--accent-border)', paddingTop: '1rem', textAlign: 'left' }}>
            <div style={{ fontWeight: 800, fontSize: '0.85rem', marginBottom: '0.45rem' }}>💬 Room Chat & Activity</div>
            <div
              style={{
                height: '130px',
                overflowY: 'auto',
                background: 'var(--bg-canvas)',
                border: '1px solid var(--accent-border)',
                borderRadius: 'var(--radius-md)',
                padding: '0.6rem 0.75rem',
                fontSize: '0.82rem',
                marginBottom: '0.5rem'
              }}
            >
              {messages.map((m) => (
                <div key={m.id} style={{ marginBottom: '0.3rem' }}>
                  {m.type === 'CHAT' ? (
                    <span>
                      <strong>{m.sender}:</strong> {m.text}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>{m.text}</span>
                  )}
                </div>
              ))}
              <div ref={chatBottomRef} />
            </div>
            <form onSubmit={handleSendChat} style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Say something..."
                maxLength={120}
                style={{
                  flex: 1,
                  padding: '0.5rem 0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1.5px solid var(--accent-border)',
                  fontSize: '0.88rem'
                }}
              />
              <button type="submit" className="btn btn-secondary" style={{ padding: '0.5rem 0.9rem' }}>
                <Send size={15} />
              </button>
            </form>
          </div>
        </div>
      )}

      <HostPasscodeModal
        isOpen={showPassModal}
        onClose={() => setShowPassModal(false)}
        onSuccess={() => {
          setShowPassModal(false);
          executeCreateRoom();
        }}
      />
    </div>
  );
}

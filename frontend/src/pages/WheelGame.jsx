import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { ArrowLeft, Shuffle, ArrowDownAZ, Trash2, Volume2, VolumeX, RotateCw, X, Maximize, Minimize } from 'lucide-react';

const STORAGE_KEY = 'lq_wheel_entries';
const DURATION_KEY = 'lq_wheel_duration';
const MIN_DURATION_MS = 1000;
const MAX_DURATION_MS = 10 * 60 * 1000;
const DURATION_PRESETS = [
  { label: '5s', ms: 5000 },
  { label: '10s', ms: 10000 },
  { label: '30s', ms: 30000 },
  { label: '1 min', ms: 60000 }
];
const MAX_ENTRIES = 100;
const CANVAS_SIZE = 560;
const DEFAULT_ENTRIES = ['Lester', 'Anna', 'Mark', 'Joy', 'Paolo', 'Grace', 'Carlo', 'Mia'];

const SEGMENT_COLORS = [
  '#EF4444', '#F97316', '#EAB308', '#22C55E', '#14B8A6',
  '#3B82F6', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16'
];

const TWO_PI = Math.PI * 2;

function loadEntries() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved) && saved.length > 0) return saved.slice(0, MAX_ENTRIES);
  } catch (e) {}
  return DEFAULT_ENTRIES;
}

function loadDurationMs() {
  try {
    const saved = Number(localStorage.getItem(DURATION_KEY));
    if (saved >= MIN_DURATION_MS && saved <= MAX_DURATION_MS) return saved;
  } catch (e) {}
  return 7000;
}

function shadeColor(hex, percent) {
  const num = parseInt(hex.slice(1), 16);
  const amt = Math.round(2.55 * percent);
  const r = Math.min(255, Math.max(0, (num >> 16) + amt));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amt));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amt));
  return `rgb(${r}, ${g}, ${b})`;
}

function drawWheel(canvas, entries, rotation) {
  if (!canvas) return;
  const dpr = (window.devicePixelRatio || 1) * 1.6;
  const size = CANVAS_SIZE;
  if (canvas.width !== size * dpr) {
    canvas.width = size * dpr;
    canvas.height = size * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 46;
  const count = entries.length;
  const segAngle = TWO_PI / count;

  // Roulette wooden bowl (static, behind the spinning wheel)
  const bowlRadius = size / 2 - 2;
  const wood = ctx.createRadialGradient(cx - 60, cy - 70, radius * 0.6, cx, cy, bowlRadius);
  wood.addColorStop(0, '#B45309');
  wood.addColorStop(0.5, '#7C2D12');
  wood.addColorStop(1, '#2A0F03');
  ctx.beginPath();
  ctx.arc(cx, cy, bowlRadius, 0, TWO_PI);
  ctx.fillStyle = wood;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FCD34D';
  ctx.beginPath();
  ctx.arc(cx, cy, bowlRadius - 3, 0, TWO_PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 18, 0, TWO_PI);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(252, 211, 77, 0.8)';
  ctx.stroke();

  // Ball track shading (dark groove between bowl and wheel)
  const track = ctx.createRadialGradient(cx, cy, radius, cx, cy, radius + 18);
  track.addColorStop(0, 'rgba(0,0,0,0.65)');
  track.addColorStop(1, 'rgba(0,0,0,0.05)');
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 18, 0, TWO_PI);
  ctx.fillStyle = track;
  ctx.fill();

  // Brass diamond studs on the bowl (static)
  const bowlStuds = 24;
  for (let i = 0; i < bowlStuds; i++) {
    const a = (i / bowlStuds) * TWO_PI;
    const sx = cx + Math.cos(a) * (radius + 31);
    const sy = cy + Math.sin(a) * (radius + 31);
    const stud = ctx.createRadialGradient(sx - 1.5, sy - 1.5, 0.5, sx, sy, 5);
    stud.addColorStop(0, '#FFFBEB');
    stud.addColorStop(1, '#B45309');
    ctx.beginPath();
    ctx.arc(sx, sy, 4.5, 0, TWO_PI);
    ctx.fillStyle = stud;
    ctx.fill();
  }

  // Segments
  for (let i = 0; i < count; i++) {
    const start = rotation + i * segAngle;
    const end = start + segAngle;
    const base = SEGMENT_COLORS[i % SEGMENT_COLORS.length];

    const grad = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
    grad.addColorStop(0, shadeColor(base, 28));
    grad.addColorStop(0.55, base);
    grad.addColorStop(1, shadeColor(base, -22));

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, start, end);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Label
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(start + segAngle / 2);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const fontSize = Math.max(11, Math.min(30, (radius * segAngle) * 0.55, 30));
    ctx.font = `800 ${fontSize}px 'Segoe UI', Arial, sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    let label = entries[i];
    const maxWidth = radius * 0.68;
    while (label.length > 1 && ctx.measureText(label).width > maxWidth) {
      label = label.slice(0, -1);
    }
    if (label !== entries[i]) label = `${label.slice(0, -1)}…`;
    ctx.fillText(label, radius - 22, 0);
    ctx.restore();
  }

  // Glossy highlight
  const gloss = ctx.createLinearGradient(0, 0, size, size);
  gloss.addColorStop(0, 'rgba(255,255,255,0.28)');
  gloss.addColorStop(0.5, 'rgba(255,255,255,0)');
  gloss.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TWO_PI);
  ctx.fillStyle = gloss;
  ctx.fill();

  // Gold rim around the wheel
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 2, 0, TWO_PI);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#FBBF24';
  ctx.stroke();

  // Roulette-style chrome cone with rotating spokes
  const spokeLength = 78;
  for (let i = 0; i < 4; i++) {
    const a = rotation + (i * Math.PI) / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    const spokeGrad = ctx.createLinearGradient(0, -5, 0, 5);
    spokeGrad.addColorStop(0, '#F9FAFB');
    spokeGrad.addColorStop(1, '#6B7280');
    ctx.fillStyle = spokeGrad;
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 6;
    ctx.fillRect(0, -5, spokeLength, 10);
    ctx.beginPath();
    ctx.arc(spokeLength, 0, 8, 0, TWO_PI);
    ctx.fillStyle = '#FCD34D';
    ctx.fill();
    ctx.restore();
  }

  const cone = ctx.createRadialGradient(cx - 14, cy - 14, 4, cx, cy, 62);
  cone.addColorStop(0, '#FFFFFF');
  cone.addColorStop(0.45, '#D1D5DB');
  cone.addColorStop(1, '#4B5563');
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, TWO_PI);
  ctx.fillStyle = cone;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 14;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#FCD34D';
  ctx.stroke();
}

export function WheelGame() {
  const [entryText, setEntryText] = useState(() => loadEntries().join('\n'));
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState(null);
  const [tilt, setTilt] = useState(45);
  const [lift, setLift] = useState(30);
  const dragRef = useRef(null);
  const rootRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === rootRef.current);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const handleToggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (rootRef.current && rootRef.current.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      }
    } catch (e) {}
  };
  const [soundOn, setSoundOn] = useState(true);
  const [history, setHistory] = useState([]);
  const [durationMs, setDurationMs] = useState(loadDurationMs);
  const [durationUnit, setDurationUnit] = useState(() => (loadDurationMs() % 60000 === 0 ? 'min' : 'sec'));
  const [remainingMs, setRemainingMs] = useState(0);
  const lastTickTimeRef = useRef(0);

  const canvasRef = useRef(null);
  const rotationRef = useRef(0);
  const rafRef = useRef(null);
  const audioRef = useRef(null);
  const lastTickIndexRef = useRef(-1);

  const entries = useMemo(
    () =>
      entryText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, MAX_ENTRIES),
    [entryText]
  );

  // Persist entries
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch (e) {}
  }, [entries]);

  useEffect(() => {
    try {
      localStorage.setItem(DURATION_KEY, String(durationMs));
    } catch (e) {}
  }, [durationMs]);

  // Redraw on entry changes
  useEffect(() => {
    if (entries.length > 0) {
      drawWheel(canvasRef.current, entries, rotationRef.current);
    } else if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
  }, [entries]);

  // Cleanup animation frame
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (audioRef.current) {
        try { audioRef.current.close(); } catch (e) {}
      }
    };
  }, []);

  const ensureAudio = () => {
    try {
      if (!audioRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        audioRef.current = new AudioCtx();
      }
      if (audioRef.current.state === 'suspended') {
        audioRef.current.resume();
      }
      return audioRef.current;
    } catch (e) {
      return null;
    }
  };

  const playTone = (frequency, durationSec, volume, type = 'triangle', delaySec = 0) => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      const startAt = audio.currentTime + delaySec;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, startAt);
      gain.gain.setValueAtTime(volume, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + durationSec);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(startAt);
      osc.stop(startAt + durationSec + 0.02);
    } catch (e) {}
  };

  // Clicky wheel tick; throttled so very fast spins don't flood the audio engine
  const playTick = (speedRatio = 1) => {
    if (!soundOn) return;
    const now = performance.now();
    if (now - lastTickTimeRef.current < 35) return;
    lastTickTimeRef.current = now;
    playTone(500 + speedRatio * 700, 0.07, 0.22, 'square');
    playTone(1400, 0.03, 0.12, 'triangle');
  };

  const playWinJingle = () => {
    if (!soundOn) return;
    [523, 659, 784, 1047].forEach((freq, i) => playTone(freq, 0.35, 0.25, 'triangle', i * 0.14));
    playTone(1319, 0.7, 0.25, 'sine', 0.6);
  };

  const playStartWhoosh = () => {
    if (!soundOn) return;
    [300, 450, 650, 900].forEach((freq, i) => playTone(freq, 0.2, 0.15, 'sawtooth', i * 0.06));
  };

  const getIndexAtPointer = (rotation, count) => {
    const segAngle = TWO_PI / count;
    const normalized = (((-rotation) % TWO_PI) + TWO_PI) % TWO_PI;
    return Math.floor(normalized / segAngle) % count;
  };

  const handleSpin = () => {
    if (spinning || entries.length < 2) return;
    setWinner(null);
    setSpinning(true);

    ensureAudio();
    playStartWhoosh();

    const startRotation = rotationRef.current;
    const duration = durationMs;
    const seconds = duration / 1000;
    // Longer spins get more turns so the wheel keeps real momentum
    const extraTurns = Math.min(90, Math.max(3, seconds * 1.1)) + Math.random() * 3;
    const totalDelta = extraTurns * TWO_PI + Math.random() * TWO_PI;
    const startTime = performance.now();
    setRemainingMs(duration);
    const count = entries.length;
    lastTickIndexRef.current = getIndexAtPointer(startRotation, count);

    const easeOut = (t) => 1 - Math.pow(1 - t, 4);

    const frame = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      rotationRef.current = startRotation + totalDelta * easeOut(t);
      drawWheel(canvasRef.current, entries, rotationRef.current);
      setRemainingMs(Math.max(0, duration - (now - startTime)));

      const idx = getIndexAtPointer(rotationRef.current, count);
      if (idx !== lastTickIndexRef.current) {
        lastTickIndexRef.current = idx;
        playTick(1 - t);
      }

      if (t < 1) {
        rafRef.current = requestAnimationFrame(frame);
      } else {
        const winnerIndex = getIndexAtPointer(rotationRef.current, count);
        const winnerName = entries[winnerIndex];
        setSpinning(false);
        setRemainingMs(0);
        playWinJingle();
        setWinner({ name: winnerName, index: winnerIndex });
        setHistory((prev) => [winnerName, ...prev].slice(0, 10));
        try {
          confetti({ particleCount: 150, spread: 90, origin: { y: 0.55 } });
        } catch (e) {}
      }
    };

    rafRef.current = requestAnimationFrame(frame);
  };

  const durationDisplayValue = durationUnit === 'min' ? durationMs / 60000 : durationMs / 1000;

  const handleDurationValueChange = (event) => {
    const rawValue = parseFloat(event.target.value);
    if (Number.isNaN(rawValue)) return;
    const ms = Math.round(rawValue * (durationUnit === 'min' ? 60000 : 1000));
    setDurationMs(Math.min(MAX_DURATION_MS, Math.max(MIN_DURATION_MS, ms)));
  };

  const handleDurationUnitChange = (event) => {
    setDurationUnit(event.target.value);
  };

  const handleShuffle = () => {
    if (spinning) return;
    const shuffled = [...entries];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    setEntryText(shuffled.join('\n'));
  };

  const handleSort = () => {
    if (spinning) return;
    setEntryText([...entries].sort((a, b) => a.localeCompare(b)).join('\n'));
  };

  const handleClear = () => {
    if (spinning) return;
    setEntryText('');
    setWinner(null);
  };

  const handleRemoveWinner = () => {
    if (!winner) return;
    const remaining = [...entries];
    remaining.splice(winner.index, 1);
    setEntryText(remaining.join('\n'));
    setWinner(null);
  };

  const wheelLayers = Array.from({ length: 10 }, (_, i) => i + 1);
  const coneLayers = Array.from({ length: 6 }, (_, i) => i + 1);

  const handleStagePointerDown = (event) => {
    if (event.pointerType !== 'mouse' || event.target.closest('button')) return;
    dragRef.current = { startY: event.clientY, startTilt: tilt, startLift: lift };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch (e) {}
  };

  // Drag up/down = tilt the table, hold Shift while dragging = lift the wheel
  const handleStagePointerMove = (event) => {
    if (!dragRef.current) return;
    const deltaY = event.clientY - dragRef.current.startY;
    if (event.shiftKey) {
      setLift(Math.min(100, Math.max(0, Math.round(dragRef.current.startLift - deltaY * 0.5))));
    } else {
      setTilt(Math.min(75, Math.max(0, Math.round(dragRef.current.startTilt + deltaY * 0.3))));
    }
  };

  const handleStagePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div
      ref={rootRef}
      style={{
        width: '100%',
        maxWidth: isFullscreen ? 'none' : '1060px',
        margin: '0 auto',
        textAlign: 'center',
        ...(isFullscreen
          ? {
              minHeight: '100vh',
              boxSizing: 'border-box',
              padding: '1rem 1.5rem',
              overflowY: 'auto',
              background: 'radial-gradient(circle at 50% 30%, #312E81, #0F172A 70%)',
              color: '#F8FAFC'
            }
          : {})
      }}
    >
      {/* Header Nav */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: isFullscreen ? 'flex-end' : 'space-between',
          marginBottom: isFullscreen ? '0.5rem' : '1rem',
          padding: '0 0.5rem'
        }}
      >
        {!isFullscreen && (
          <Link to="/" className="btn-subtle" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.88rem' }}>
            <ArrowLeft size={16} />
            <span>Back to Hub</span>
          </Link>
        )}
        <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="btn-subtle"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.85rem',
              ...(isFullscreen ? { color: '#F8FAFC', background: 'rgba(255,255,255,0.1)', borderRadius: 'var(--radius-pill)', padding: '0.4rem 0.85rem' } : {})
            }}
          >
            {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
            <span>{isFullscreen ? 'Exit Full Screen' : 'Full Screen'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="btn-subtle"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.85rem',
              ...(isFullscreen ? { color: '#F8FAFC', background: 'rgba(255,255,255,0.1)', borderRadius: 'var(--radius-pill)', padding: '0.4rem 0.85rem' } : {})
            }}
          >
            {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span>{soundOn ? 'Sound On' : 'Sound Off'}</span>
          </button>
        </div>
      </div>

      {!isFullscreen && (
        <>
          <h1 style={{ fontSize: '2.2rem', fontWeight: 900, marginBottom: '0.25rem' }}>🎡 Wheel ni Les</h1>
          <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem', fontSize: '0.95rem' }}>
            Add names, spin the 3D wheel, and let fate pick the winner!
          </p>
        </>
      )}

      <div
        style={{
          display: 'flex',
          gap: '1.5rem',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: isFullscreen ? 'center' : 'flex-start',
          minHeight: isFullscreen ? 'calc(100vh - 80px)' : 'auto'
        }}
      >
        {/* WHEEL STAGE */}
        <div style={{ flex: '1 1 460px', minWidth: 0 }}>
          <div
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={handleStagePointerUp}
            title="Drag up/down to tilt. Hold Shift + drag to lift."
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: isFullscreen ? 'min(80vh, 820px)' : `${CANVAS_SIZE}px`,
              margin: '0 auto',
              padding: '2rem 0 3rem',
              perspective: '1100px',
              cursor: 'grab',
              userSelect: 'none'
            }}
          >
            {/* Ground shadow: gets smaller and softer as the wheel is lifted */}
            <div
              style={{
                position: 'absolute',
                left: '50%',
                bottom: '1.2rem',
                width: `${86 - lift * 0.3}%`,
                height: `${Math.max(10, 52 * Math.cos((tilt * Math.PI) / 180) * 0.6 + 10)}%`,
                transform: 'translateX(-50%)',
                borderRadius: '50%',
                background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.55), rgba(0,0,0,0) 70%)',
                filter: `blur(${6 + lift * 0.18}px)`,
                opacity: 0.85 - lift * 0.004,
                transition: 'all 0.3s ease',
                pointerEvents: 'none'
              }}
            />
            <div
              style={{
                position: 'relative',
                width: '100%',
                aspectRatio: '1 / 1',
                transform: `translateY(${-lift * 0.9}px) rotateX(${tilt}deg)`,
                transformStyle: 'preserve-3d',
                transition: dragRef.current ? 'none' : 'transform 0.3s ease'
              }}
            >
              {/* Real 3D wooden bowl layers stacked behind the wheel */}
              {wheelLayers.map((layer) => (
                <div
                  key={`layer-${layer}`}
                  style={{
                    position: 'absolute',
                    inset: `${layer * 0.5}%`,
                    borderRadius: '50%',
                    transform: `translateZ(${-layer * 4}px)`,
                    background: layer % 2 === 0 ? '#5B210A' : '#3F1706',
                    border: '1px solid rgba(252, 211, 77, 0.25)',
                    pointerEvents: 'none'
                  }}
                />
              ))}
              <canvas
                ref={canvasRef}
                style={{ position: 'relative', width: '100%', height: '100%', display: 'block', transform: 'translateZ(2px)' }}
              />
              {/* Raised chrome cone (stacked discs) */}
              {coneLayers.map((layer) => (
                <div
                  key={`cone-${layer}`}
                  style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    width: `${15 - layer * 1.8}%`,
                    aspectRatio: '1 / 1',
                    borderRadius: '50%',
                    transform: `translate(-50%, -50%) translateZ(${6 + layer * 4}px)`,
                    background: `radial-gradient(circle at 35% 30%, #FFFFFF, #${layer % 2 ? 'D1D5DB' : '9CA3AF'} 60%, #4B5563)`,
                    boxShadow: '0 0 4px rgba(0,0,0,0.5)',
                    pointerEvents: 'none'
                  }}
                />
              ))}
              {/* Pointer */}
              <div
                style={{
                  position: 'absolute',
                  right: '-6px',
                  top: '50%',
                  transform: 'translateY(-50%) translateZ(14px)',
                  width: 0,
                  height: 0,
                  borderTop: '20px solid transparent',
                  borderBottom: '20px solid transparent',
                  borderRight: '46px solid #F8FAFC',
                  filter: 'drop-shadow(0 4px 4px rgba(0,0,0,0.6))',
                  zIndex: 5
                }}
              />
              {/* Spin button on hub */}
              <button
                type="button"
                onClick={handleSpin}
                disabled={spinning || entries.length < 2}
                aria-label="Spin the wheel"
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%) translateZ(34px)',
                  width: '12%',
                  aspectRatio: '1 / 1',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'transparent',
                  cursor: spinning || entries.length < 2 ? 'not-allowed' : 'pointer',
                  fontWeight: 900,
                  fontSize: '0.7rem',
                  color: '#374151',
                  zIndex: 6
                }}
              >
                SPIN
              </button>
            </div>
          </div>

          {!isFullscreen && (
            <>
              {/* 3D Tilt + Lift Controls */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', marginTop: '-0.5rem', fontSize: '0.82rem', fontWeight: 700, flexWrap: 'wrap' }}>
                <span>🔄 Tilt</span>
                <input
                  type="range"
                  min="0"
                  max="75"
                  value={tilt}
                  onChange={(e) => setTilt(Number(e.target.value))}
                  style={{ width: '130px' }}
                />
                <span style={{ minWidth: '2.2rem' }}>{tilt}°</span>
                <span>⬆️ Lift</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={lift}
                  onChange={(e) => setLift(Number(e.target.value))}
                  style={{ width: '130px' }}
                />
                <span style={{ minWidth: '2.2rem' }}>{lift}</span>
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                Tip: drag the wheel up/down to tilt it, or Shift + drag to lift it.
              </div>

              {/* Spin Duration Config */}
              <div style={{ marginTop: '1rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'center', alignItems: 'center', fontSize: '0.85rem', fontWeight: 700 }}>
                <span>⏱️ Spin Time</span>
                <input
                  type="number"
                  min="1"
                  max={durationUnit === 'min' ? 10 : 600}
                  step={durationUnit === 'min' ? 0.5 : 1}
                  value={durationDisplayValue}
                  onChange={handleDurationValueChange}
                  disabled={spinning}
                  style={{ width: '80px', padding: '0.35rem 0.5rem', borderRadius: 'var(--radius-md)', border: '1.5px solid var(--accent-border)', fontWeight: 700 }}
                />
                <select
                  value={durationUnit}
                  onChange={handleDurationUnitChange}
                  disabled={spinning}
                  style={{ padding: '0.35rem 0.5rem', borderRadius: 'var(--radius-md)', border: '1.5px solid var(--accent-border)', fontWeight: 700 }}
                >
                  <option value="sec">seconds</option>
                  <option value="min">minutes</option>
                </select>
              </div>
              <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.4rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={spinning}
                    onClick={() => {
                      setDurationMs(preset.ms);
                      setDurationUnit(preset.ms >= 60000 ? 'min' : 'sec');
                    }}
                    className="btn btn-secondary"
                    style={{
                      padding: '0.25rem 0.7rem',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      borderColor: durationMs === preset.ms ? '#7C3AED' : undefined,
                      color: durationMs === preset.ms ? '#7C3AED' : undefined
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>Min 1 second, max 10 minutes.</div>
            </>
          )}

          <button
            type="button"
            onClick={handleSpin}
            disabled={spinning || entries.length < 2}
            className="btn btn-primary"
            style={{
              marginTop: '1.25rem',
              padding: '0.9rem 3rem',
              fontSize: '1.15rem',
              fontWeight: 900,
              borderRadius: 'var(--radius-pill)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}
          >
            <RotateCw size={20} />
            <span>{spinning ? `SPINNING... ${Math.ceil(remainingMs / 1000)}s` : entries.length < 2 ? 'ADD AT LEAST 2 NAMES' : 'SPIN THE WHEEL'}</span>
          </button>
        </div>

        {/* ENTRIES / RECENT WINNERS PANEL */}
        <div
          className="panel"
          style={{
            flex: isFullscreen ? '0 1 280px' : '1 1 280px',
            maxWidth: '360px',
            padding: '1.1rem',
            textAlign: 'left',
            ...(isFullscreen
              ? {
                  background: 'rgba(15, 23, 42, 0.72)',
                  border: '1.5px solid rgba(255, 255, 255, 0.16)',
                  color: '#F8FAFC',
                  backdropFilter: 'blur(8px)'
                }
              : {})
          }}
        >
          {!isFullscreen && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                <span style={{ fontWeight: 800 }}>Names ({entries.length})</span>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button type="button" onClick={handleShuffle} disabled={spinning} className="btn btn-secondary" style={{ padding: '0.3rem 0.55rem', fontSize: '0.75rem' }} title="Shuffle">
                    <Shuffle size={14} />
                  </button>
                  <button type="button" onClick={handleSort} disabled={spinning} className="btn btn-secondary" style={{ padding: '0.3rem 0.55rem', fontSize: '0.75rem' }} title="Sort A-Z">
                    <ArrowDownAZ size={14} />
                  </button>
                  <button type="button" onClick={handleClear} disabled={spinning} className="btn btn-secondary" style={{ padding: '0.3rem 0.55rem', fontSize: '0.75rem' }} title="Clear all">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <textarea
                value={entryText}
                onChange={(e) => setEntryText(e.target.value)}
                disabled={spinning}
                placeholder={'One name per line...\nLester\nAnna\nMark'}
                rows={12}
                maxLength={5000}
                style={{
                  width: '100%',
                  resize: 'vertical',
                  padding: '0.7rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1.5px solid var(--accent-border)',
                  fontFamily: 'inherit',
                  fontSize: '0.92rem',
                  boxSizing: 'border-box'
                }}
              />
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                One name per line. Max {MAX_ENTRIES} names. Saved on this device.
              </div>
            </>
          )}

          {(isFullscreen || history.length > 0) && (
            <div style={{ marginTop: isFullscreen ? 0 : '1rem' }}>
              <div style={{ fontWeight: 800, fontSize: isFullscreen ? '1rem' : '0.85rem', marginBottom: '0.5rem' }}>
                🏆 Recent Winners
              </div>
              {history.length > 0 ? (
                <ol style={{ margin: 0, paddingLeft: '1.25rem', fontSize: isFullscreen ? '0.95rem' : '0.85rem', lineHeight: 1.6 }}>
                  {history.map((name, idx) => (
                    <li key={`${name}-${idx}`}>{name}</li>
                  ))}
                </ol>
              ) : (
                <div style={{ fontSize: '0.82rem', opacity: 0.7 }}>No winners yet. Spin the wheel!</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* WINNER MODAL */}
      {winner && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem'
          }}
          onClick={() => setWinner(null)}
        >
          <div
            className="panel"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '420px', width: '100%', padding: '2rem', textAlign: 'center', position: 'relative' }}
          >
            <button
              type="button"
              onClick={() => setWinner(null)}
              className="btn-subtle"
              style={{ position: 'absolute', top: '0.6rem', right: '0.6rem' }}
              aria-label="Close"
            >
              <X size={18} />
            </button>
            <div style={{ fontSize: '2.6rem' }}>🏆</div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 700 }}>THE WINNER IS</div>
            <div
              style={{
                fontSize: '2.2rem',
                fontWeight: 900,
                margin: '0.4rem 0 1.25rem',
                wordBreak: 'break-word',
                color: SEGMENT_COLORS[winner.index % SEGMENT_COLORS.length]
              }}
            >
              {winner.name}
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" onClick={handleRemoveWinner} className="btn btn-secondary" style={{ fontWeight: 800 }}>
                Remove Name
              </button>
              <button type="button" onClick={() => setWinner(null)} className="btn btn-primary" style={{ fontWeight: 800 }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

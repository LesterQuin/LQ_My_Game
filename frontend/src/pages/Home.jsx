import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Users, Edit3, MessageCircle, Heart, ArrowRight, Grid, Flame, Layers, RotateCw, Waves, Search } from 'lucide-react';

export function Home() {
  return (
    <div style={{ width: '100%', maxWidth: '960px', margin: '0 auto', textAlign: 'center' }}>
      {/* Top Brand Pill */}
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          backgroundColor: 'var(--accent-terracotta-subtle)',
          color: 'var(--accent-terracotta)',
          padding: '0.4rem 1.15rem',
          borderRadius: 'var(--radius-pill)',
          fontSize: '0.85rem',
          fontWeight: 600,
          marginBottom: '1rem'
        }}
      >
        <Sparkles size={16} />
        <span>Welcome to Lester's Games</span>
      </div>

      <h1
        style={{
          fontSize: '2.75rem',
          fontWeight: 800,
          color: 'var(--text-main)',
          marginBottom: '0.6rem',
          lineHeight: 1.15,
          letterSpacing: '-0.03em'
        }}
      >
        Welcome to Lester's Game
      </h1>

      <p
        style={{
          fontSize: '1.15rem',
          color: 'var(--text-muted)',
          lineHeight: 1.5,
          marginBottom: '2.5rem',
          maxWidth: '520px',
          margin: '0 auto 2.5rem'
        }}
      >
        Hope you enjoy! Choose a game below, start a private room in seconds, or join your friends.
      </p>

      {/* Two Game Mode Cards Grid */}
      <div className="hub-games-grid">
        {/* Game 1: Comfort ni Les */}
        <div className="hub-game-card">
          <div className="hub-card-header">
            <div className="hub-game-icon cards">
              <MessageCircle size={28} color="#D96B43" />
            </div>
            <span className="hub-tag">Reflection</span>
          </div>

          <h3 className="hub-game-title">Comfort ni Les</h3>
          <p className="hub-game-desc">
            A warm 120-question conversation deck in Tagalog and English. Connect, listen, and share heartfelt thoughts.
          </p>

          <Link
            to="/create?mode=cards"
            className="btn btn-primary btn-block"
            style={{ padding: '0.85rem', fontSize: '0.95rem', marginTop: 'auto' }}
          >
            <span>Host Comfort ni Les</span>
            <ArrowRight size={16} />
          </Link>
        </div>

        {/* Game 2: Draw mo Ayusin mo */}
        <div className="hub-game-card highlight">
          <div className="hub-card-header">
            <div className="hub-game-icon draw">
              <Edit3 size={28} color="#2A9D8F" />
            </div>
            <span className="hub-tag new">New Game!</span>
          </div>

          <h3 className="hub-game-title">Draw mo Ayusin mo</h3>
          <p className="hub-game-desc">
            Pictionary-style fun! Take turns drawing on your screen while others guess the English word against the clock.
          </p>

          <Link
            to="/create?mode=draw"
            className="btn btn-primary btn-block"
            style={{
              padding: '0.85rem',
              fontSize: '0.95rem',
              marginTop: 'auto',
              backgroundColor: '#2A9D8F',
              borderColor: '#2A9D8F'
            }}
          >
            <span>Host Draw mo Ayusin mo</span>
            <ArrowRight size={16} />
          </Link>
        </div>

        {/* Game 3: Tic-Tok-Too */}
        <div className="hub-game-card">
          <div className="hub-card-header">
            <div className="hub-game-icon tictac">
              <Grid size={28} color="#E76F51" />
            </div>
            <span className="hub-tag new">1 vs AI / 2 Players</span>
          </div>

          <h3 className="hub-game-title">Tic-Tok-Too</h3>
          <p className="hub-game-desc">
            Classic 3x3 strategy! Play online with a friend via link or challenge the smart computer.
          </p>

          <Link
            to="/tictactoe"
            className="btn btn-primary btn-block"
            style={{
              padding: '0.85rem',
              fontSize: '0.95rem',
              marginTop: 'auto',
              backgroundColor: '#E76F51',
              borderColor: '#E76F51'
            }}
          >
            <span>Play Tic-Tok-Too</span>
            <ArrowRight size={16} />
          </Link>
        </div>

        {/* Game 4: Matinick si Les */}
        <div className="hub-game-card highlight">
          <div className="hub-card-header">
            <div className="hub-game-icon matinik" style={{ backgroundColor: 'rgba(217, 107, 67, 0.15)', borderRadius: '12px', padding: '8px' }}>
              <Flame size={28} color="#D96B43" />
            </div>
            <span className="hub-tag new">New Math Duel!</span>
          </div>

          <h3 className="hub-game-title">Matinick si Les</h3>
          <p className="hub-game-desc">
            Fast mental math race! Secretly pick your numbers, reveal the random operation, and buzz in the answer first.
          </p>

          <Link
            to="/matinik"
            className="btn btn-primary btn-block"
            style={{
              padding: '0.85rem',
              fontSize: '0.95rem',
              marginTop: 'auto',
              backgroundColor: '#D96B43',
              borderColor: '#D96B43'
            }}
          >
            <span>Play Matinick si Les</span>
            <ArrowRight size={16} />
          </Link>
        </div>

        {/* Game 5: Uno ni Les */}
        <div className="hub-game-card highlight">
          <div className="hub-card-header">
            <div className="hub-game-icon uno" style={{ backgroundColor: '#FEE2E2', borderRadius: '12px', padding: '8px' }}>
              <Layers size={28} color="#DC2626" />
            </div>
            <span className="hub-tag new" style={{ backgroundColor: '#DC2626', color: '#FFF' }}>New Game!</span>
          </div>

          <h3 className="hub-game-title">Uno ni Les</h3>
          <p className="hub-game-desc">
            Classic Uno card game! Match by color or number, play Wild and action cards, and shout "UNO!" before anyone catches you!
          </p>

          <Link
            to="/uno"
            className="btn btn-primary btn-block"
            style={{
              padding: '0.85rem',
              fontSize: '0.95rem',
              marginTop: 'auto',
              backgroundColor: '#DC2626',
              borderColor: '#DC2626'
            }}
          >
            <span>Play Uno ni Les</span>
            <ArrowRight size={16} />
          </Link>
        </div>

        {/* Game 6: Wheel ni Les */}
        <div className="hub-game-card highlight">
          <div className="hub-card-header">
            <div className="hub-game-icon wheel" style={{ backgroundColor: '#EDE9FE', borderRadius: '12px', padding: '8px' }}>
              <RotateCw size={28} color="#7C3AED" />
            </div>
            <span className="hub-tag new" style={{ backgroundColor: '#7C3AED', color: '#FFF' }}>New Game!</span>
          </div>

          <h3 className="hub-game-title">Wheel ni Les</h3>
          <p className="hub-game-desc">
            Spin the 3D wheel of names! Add your names, spin, and let the wheel pick a random winner.
          </p>

          <Link
            to="/wheel"
            className="btn btn-primary btn-block"
            style={{
              padding: '0.85rem',
              fontSize: '0.95rem',
              marginTop: 'auto',
              backgroundColor: '#7C3AED',
              borderColor: '#7C3AED'
            }}
          >
            <span>Spin Wheel ni Les</span>
            <ArrowRight size={16} />
          </Link>
        </div>

        {/* Game 7: Sinking Floor ni Les */}
        <div className="hub-game-card highlight">
          <div className="hub-card-header">
            <div className="hub-game-icon" style={{ backgroundColor: '#E0F2FE', borderRadius: '12px', padding: '8px' }}>
              <Waves size={28} color="#0284C7" />
            </div>
            <span className="hub-tag new" style={{ backgroundColor: '#0284C7', color: '#FFF' }}>New Game!</span>
          </div>

          <h3 className="hub-game-title">Sinking Floor ni Les</h3>
          <p className="hub-game-desc">
            Type the longest valid answer for each random category to build your tower higher — shortest word sinks!
          </p>

          <Link
            to="/sinking-floor"
            className="btn btn-primary btn-block"
            style={{
              padding: '0.85rem',
              fontSize: '0.95rem',
              marginTop: 'auto',
              backgroundColor: '#0284C7',
              borderColor: '#0284C7'
            }}
          >
            <span>Play Sinking Floor</span>
            <ArrowRight size={16} />
          </Link>
        </div>

        {/* Game 8: Spy si Les */}
        <div className="hub-game-card highlight">
          <div className="hub-card-header">
            <div className="hub-game-icon" style={{ backgroundColor: '#EDE9FE', borderRadius: '12px', padding: '8px' }}>
              <Search size={28} color="#6D28D9" />
            </div>
            <span className="hub-tag new" style={{ backgroundColor: '#6D28D9', color: '#FFF' }}>New Game!</span>
          </div>

          <h3 className="hub-game-title">Spy si Les</h3>
          <p className="hub-game-desc">
            Describe your secret word without giving it away! 1 player has a different word — spot the Spy and vote them out!
          </p>

          <Link
            to="/spy"
            className="btn btn-primary btn-block"
            style={{
              padding: '0.85rem',
              fontSize: '0.95rem',
              marginTop: 'auto',
              backgroundColor: '#6D28D9',
              borderColor: '#6D28D9'
            }}
          >
            <span>Play Spy si Les</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>

      {/* Join Any Game Button */}
      <div style={{ marginTop: '2.25rem' }}>
        <Link
          to="/join"
          className="btn btn-secondary"
          style={{
            fontSize: '1.05rem',
            padding: '0.9rem 2.5rem',
            borderRadius: 'var(--radius-pill)',
            border: '1.5px solid var(--accent-border)'
          }}
        >
          <Users size={18} />
          <span>Have a Room Code? Join Game</span>
        </Link>
      </div>

      <div
        style={{
          borderTop: '1px solid var(--accent-border)',
          marginTop: '2.5rem',
          paddingTop: '1.5rem',
          fontSize: '0.85rem',
          color: 'var(--text-light)',
          lineHeight: 1.6
        }}
      >
        <p>Zero signups • Ephemeral P2P sessions • Built for friends & family</p>
      </div>
    </div>
  );
}

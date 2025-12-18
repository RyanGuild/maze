import * as React from 'react';

interface HeaderProps {
  connected: boolean;
  onNewGame: () => void;
  gameActive: boolean;
  onBackHome?: () => void;
}

export function Header({ connected, onNewGame, gameActive, onBackHome }: HeaderProps) {
  return (
    <header className="header">
      <div className="header-left">
        {onBackHome && (
          <button className="btn btn-secondary btn-icon" onClick={onBackHome} title="Back to games">
            ← Back
          </button>
        )}
        <h1 className="title">The Marsh Maze</h1>
      </div>
      <div className="header-actions">
        <button className="btn btn-primary" onClick={onNewGame}>
          {gameActive ? 'New Game' : 'Start Game'}
        </button>
        <span className={`connection-status ${connected ? 'connected' : ''}`}>
          {connected ? 'Connected' : 'Reconnecting...'}
        </span>
      </div>
    </header>
  );
}

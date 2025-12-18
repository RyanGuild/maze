
import * as React from 'react';
import type { Player } from '../types';

interface PlayersPanelProps {
  players: Player[];
  selectedPlayerId: number | null;
  onSelectPlayer: (id: number | null) => void;
  onEditPlayer: (player: Player) => void;
  onAddPlayer: () => void;
  gameActive: boolean;
}

export function PlayersPanel({ 
  players, 
  selectedPlayerId,
  onSelectPlayer,
  onEditPlayer,
  onAddPlayer,
  gameActive,
}: PlayersPanelProps) {
  return (
    <aside className="panel players-panel">
      <div className="panel-header">
        <span>Adventurers</span>
        {!gameActive && (
          <button className="btn btn-small btn-secondary" onClick={onAddPlayer}>
            + Add
          </button>
        )}
      </div>
      <div className="panel-body">
        <div className="player-list">
          {players.length === 0 ? (
            <div className="text-muted center-content">
              <p>No adventurers yet</p>
              <button className="btn btn-secondary" onClick={onAddPlayer}>
                Add Adventurer
              </button>
            </div>
          ) : (
            players.map((player) => (
              <div 
                key={player.id} 
                className={`player-card ${selectedPlayerId === player.id ? 'selected' : ''}`}
                onClick={() => onSelectPlayer(selectedPlayerId === player.id ? null : player.id)}
              >
                <span className="player-emoji">{player.color}</span>
                <div className="player-info">
                  <div className="player-name">{player.name}</div>
                  {player.x !== undefined && player.y !== undefined && (
                    <div className="player-position">
                      ({player.x}, {player.y})
                    </div>
                  )}
                </div>
                <button 
                  className="edit-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditPlayer(player);
                  }}
                >
                  ✏️
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}

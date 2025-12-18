import type { MoveRecord } from '../lib/validators';
import * as React from 'react';

interface HistoryPanelProps {
  history: MoveRecord[];
}

const directionArrows: Record<string, string> = {
  north: '↑',
  south: '↓',
  east: '→',
  west: '←',
};

export function HistoryPanel({ history }: HistoryPanelProps) {
  const recentHistory = [...history].reverse().slice(0, 50);

  return (
    <aside className="panel">
      <div className="panel-header">Move History</div>
      <div className="panel-body">
        <div className="history-list">
          {recentHistory.length === 0 ? (
            <div className="text-muted">No moves yet</div>
          ) : (
            recentHistory.map((move, idx) => {
              const time = new Date(move.timestamp);
              const timeStr = time.toLocaleTimeString();

              return (
                <div key={`${move.timestamp}-${idx}`} className="history-item">
                  <span className="history-icon">
                    {directionArrows[move.direction] || '•'}
                  </span>
                  <div className="history-content">
                    <span className="history-player">{move.playerName}</span>{' '}
                    <span className="history-direction">{move.direction}</span>
                    <div className="history-coords">
                      ({move.from.x}, {move.from.y}) → ({move.to.x}, {move.to.y})
                      {move.tilesRevealed > 0 && ` · +${move.tilesRevealed} tile`}
                    </div>
                    <div className="history-time">{timeStr}</div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}


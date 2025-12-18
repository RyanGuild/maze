import { useState, useEffect } from 'react';
import type { Tile, Player } from '../lib/validators';
import { trpc } from '../lib/trpc';
import * as React from 'react';
import { TileSerialized } from '../lib/validators';

interface TileDetailProps {
  tile: Tile;
  players: Player[];
  onClose: () => void;
}

const LEGEND: Record<string, string> = {
  '#': 'wall',
  '.': 'floor',
  '~': 'water/swamp',
  T: 'tree',
  R: 'rock/boulder',
  C: 'chest/container',
  P: 'pillar',
  S: 'statue',
  D: 'debris',
  '^': 'trap',
  L: 'ladder/stairs',
  '*': 'campfire/light',
  '?': 'interactable',
};

const CELL_COLORS: Record<string, string> = {
  '#': 'var(--bg-dark)',
  '.': 'var(--swamp-green)',
  '~': 'var(--water)',
  T: '#2d5a3e',
  R: '#4a4a4a',
  C: 'var(--accent-gold)',
  P: '#5a5a6a',
  S: '#6a6a7a',
  D: '#4a3a2a',
  '^': 'var(--accent-rust)',
  L: '#7a6a5a',
  '*': '#d4a853',
  '?': 'var(--accent-teal)',
};

export function TileDetail({ tile, players, onClose }: TileDetailProps) {
  const [rollResult, setRollResult] = useState<{
    roll: number;
    success: boolean;
    type?: string;
    typeRoll?: number;
    encounter?: string;
  } | null>(null);

  const { data: detail, isLoading: loading } = trpc.tile.useQuery(
    { x: tile.x, y: tile.y },
    { enabled: true }
  );

  useEffect(() => {
    setRollResult(null);
  }, [tile.x, tile.y]);

  function rollEncounter() {
    if (!detail) return;
    
    const roll = Math.floor(Math.random() * 20) + 1;
    const success = roll >= detail.encounter.dc;
    
    let type: string | undefined;
    let typeRoll: number | undefined;
    let encounter: string | undefined;
    
    if (success) {
      typeRoll = Math.floor(Math.random() * 10) + 1;
      if (typeRoll <= 5) {
        type = 'harmless';
        const options = detail.encounter.tables.harmless;
        encounter = options[Math.floor(Math.random() * options.length)];
      } else if (typeRoll <= 7) {
        type = 'hazard';
        const options = detail.encounter.tables.hazards;
        encounter = options[Math.floor(Math.random() * options.length)];
      } else {
        type = 'creature';
        const options = detail.encounter.tables.creatures;
        encounter = options[Math.floor(Math.random() * options.length)];
      }
    }
    
    setRollResult({ roll, success, type, typeRoll, encounter });
  }

  function renderLayout() {
    if (!detail?.template?.layout) return null;

    const rotateLayout90 = (layout: string[]): string[] => {
      if (layout.length === 0) return layout;
      const height = layout.length;
      const width = layout[0]?.length ?? 0;
      const rotated: string[] = [];
      for (let row = 0; row < width; row++) {
        let rotatedRow = '';
        for (let col = 0; col < height; col++) {
          const sourceRow = height - 1 - col;
          const sourceCol = row;
          rotatedRow += layout[sourceRow]?.[sourceCol] ?? ' ';
        }
        rotated.push(rotatedRow);
      }
      return rotated;
    };

    const rotateLayout = (layout: string[], degrees: number): string[] => {
      const normalized = ((degrees % 360) + 360) % 360;
      if (normalized === 0) return layout;
      if (![90, 180, 270].includes(normalized)) return layout;
      let out = layout;
      const turns = normalized / 90;
      for (let i = 0; i < turns; i++) out = rotateLayout90(out);
      return out;
    };

    const rotation = detail.tile.rotation ?? 0;
    const layout = rotation ? rotateLayout(detail.template.layout, rotation) : detail.template.layout;
    
    return (
      <div className="tile-layout">
        {layout.map((row, y) => (
          <div key={y} className="layout-row">
            {row.split('').map((cell, x) => (
              <div
                key={x}
                className="layout-cell"
                style={{ background: CELL_COLORS[cell] || 'var(--bg-dark)' }}
                title={LEGEND[cell] || 'unknown'}
              />
            ))}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="tile-detail-overlay" onClick={onClose}>
      <div className="tile-detail-panel" onClick={(e) => e.stopPropagation()}>
        <button className="close-btn" onClick={onClose}>×</button>
        
        {loading ? (
          <div className="loading">Loading tile data...</div>
        ) : !detail || 'error' in detail ? (
          <div className="error">Failed to load tile data</div>
        ) : (
          <>
            <div className="tile-detail-header">
              <h2>{detail.template?.name || `Tile (${tile.x}, ${tile.y})`}</h2>
              <span className="tile-id">{detail.template?.id || (tile as unknown as TileSerialized).tileTemplateId}</span>
            </div>
            
            {detail.template?.description && (
              <p className="tile-description">{detail.template.description}</p>
            )}
            
            <div className="tile-detail-grid">
              <div className="tile-detail-section">
                <h3>Layout</h3>
                {renderLayout()}
                
                {detail.template?.tags && detail.template.tags.length > 0 && (
                  <div className="tags">
                    {detail.template.tags.map((tag) => (
                      <span key={tag} className="tag">{tag}</span>
                    ))}
                  </div>
                )}
              </div>
              
              <div className="tile-detail-section">
                <h3>Encounter Data</h3>
                <div className="encounter-info">
                  <div className="stat-row">
                    <span className="stat-label">Terrain</span>
                    <span className="stat-value terrain">{detail.encounter.terrain}</span>
                  </div>
                  <div className="stat-row">
                    <span className="stat-label">Encounter DC</span>
                    <span className="stat-value dc">{detail.encounter.dc}</span>
                  </div>
                  <div className="stat-row">
                    <span className="stat-label">Chance</span>
                    <span className="stat-value">
                      {(((21 - detail.encounter.dc) / 20) * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>
                
                <button className="roll-btn" onClick={rollEncounter}>
                  🎲 Roll Encounter Check
                </button>
                
                {rollResult && (
                  <div className={`roll-result ${rollResult.success ? 'success' : 'failure'}`}>
                    <div className="roll-value">
                      d20: <strong>{rollResult.roll}</strong>
                      {rollResult.success ? ' ≥ ' : ' < '}
                      {detail.encounter.dc}
                    </div>
                    {rollResult.success ? (
                      <>
                        <div className="roll-type">
                          <span className="type-icon">
                            {rollResult.type === 'harmless' && '🌿'}
                            {rollResult.type === 'hazard' && '⚠️'}
                            {rollResult.type === 'creature' && '👹'}
                          </span>
                          {rollResult.type?.toUpperCase()}
                          <span className="type-roll">(d10: {rollResult.typeRoll})</span>
                        </div>
                        <div className="roll-encounter">{rollResult.encounter}</div>
                      </>
                    ) : (
                      <div className="no-encounter">✅ No encounter</div>
                    )}
                  </div>
                )}
              </div>
            </div>
            
            <div className="tile-detail-section full-width">
              <h3>Encounter Tables ({detail.encounter.terrain})</h3>
              <div className="encounter-tables">
                <div className="encounter-table">
                  <h4>🌿 Harmless (1-5)</h4>
                  <ul>
                    {detail.encounter.tables.harmless.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
                <div className="encounter-table">
                  <h4>⚠️ Hazards (6-7)</h4>
                  <ul>
                    {detail.encounter.tables.hazards.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
                <div className="encounter-table">
                  <h4>👹 Creatures (8-10)</h4>
                  <ul>
                    {detail.encounter.tables.creatures.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            
            {detail.template?.features && detail.template.features.length > 0 && (
              <div className="tile-detail-section full-width">
                <h3>Features</h3>
                <div className="features-list">
                  {detail.template.features.map((f, i) => (
                    <div key={i} className="feature-item">
                      <span className="feature-type">{f.type}</span>
                      <span className="feature-name">{f.name}</span>
                      {f.dc && <span className="feature-dc">DC {f.dc}</span>}
                      {f.damage && <span className="feature-damage">{f.damage}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {detail.players.length > 0 && (
              <div className="tile-detail-section full-width">
                <h3>Players Here</h3>
                <div className="players-here">
                  {detail.players.map((p) => (
                    <span key={p.id} className="player-badge">
                      {p.color} {p.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}


import { useState } from 'react';
import { getDoorDirections, findTileTemplate, type Direction } from '../utils/tiles';
import { trpc } from '../lib/trpc';
import * as React from 'react';
import type { 
  MazeConfig, 
  PlayerData, 
  PlayerPosition, 
  Tile 
} from '../lib/validators';
import { deserializeTile } from '../lib/tiles';
import TILES_DATA from '../data/tiles.json' assert { type: 'json' };

interface MazeMapProps {
  config: MazeConfig;
  tiles: Tile[];
  players: (PlayerData & PlayerPosition)[];
  selectedPlayerId: number | null;
  onTileClick?: (tile: Tile) => void;
  onPlayerClick?: (playerId: number) => void;
  onMovePlayer?: (playerId: number, direction: Direction) => void;
}

// Direction offsets and their opposites
const DIRECTION_OFFSETS: Record<Direction, { dx: number; dy: number }> = {
  north: { dx: 0, dy: -1 },
  south: { dx: 0, dy: 1 },
  east: { dx: 1, dy: 0 },
  west: { dx: -1, dy: 0 },
};

const OPPOSITE_DIRECTION: Record<Direction, Direction> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
};

export function MazeMap({ 
  config, 
  tiles, 
  players, 
  selectedPlayerId,
  onTileClick,
  onPlayerClick,
  onMovePlayer,
}: MazeMapProps) {
  const { gridWidth, gridHeight } = config;
  
  // Drag state
  const [draggingPlayer, setDraggingPlayer] = useState<PlayerData & PlayerPosition | null>(null);
  const [dragOverTile, setDragOverTile] = useState<string | null>(null);

  // Create tile lookup with derived doors
  const tileMap = (() => {
    const map = new Map<string, Tile & { doors: Direction[] }>();
    tiles.forEach((t) => {
      // deserializeTile expects a Tile from validators (with id), but we have Tile from types
      // At runtime, tiles may have id, so we cast to satisfy TypeScript
      const deserialized = deserializeTile(t as any);
      let doors: Direction[] = getDoorDirections(deserialized.tileTemplate, deserialized.rotation);
      map.set(`${t.x},${t.y}`, { ...t, doors });
    });
    return map;
  })();

  // Create player lookup
  const playerMap = (() => {
    const map = new Map<string, (PlayerData & PlayerPosition)[]>();
    players.forEach((p) => {
      if (p.x !== undefined && p.y !== undefined) {
        const key = `${p.x},${p.y}`;
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(p);
      }
    });
    return map;
  })();

  // Get valid moves from server when dragging a player
  // Include player position in query key to ensure we get fresh data
  const { data: validMovesData } = trpc.validMoves.useQuery(
    { playerId: draggingPlayer?.id ?? -1 },
    { 
      enabled: draggingPlayer !== null && draggingPlayer.id !== undefined,
      // Refetch when player position changes to ensure we have current valid moves
      refetchOnMount: true,
      refetchOnWindowFocus: false,
    }
  );

  // Convert valid moves to drop targets map
  const validDropTargets = (() => {
    if (!validMovesData || validMovesData.length === 0) {
      return new Map<string, Direction>();
    }

    const targets = new Map<string, Direction>();
    for (const move of validMovesData) {
      // Ensure coordinates are numbers and create key in same format as grid cells
      const key = `${move.x},${move.y}`;
      targets.set(key, move.direction);
    }
    
    return targets;
  })();

  // Drag handlers
  function handleDragStart(e: React.DragEvent, player: PlayerData & PlayerPosition) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(player.id));
    setDraggingPlayer(player);
    
    // Add dragging class to body for cursor
    document.body.classList.add('dragging-player');
  }

  function handleDragEnd() {
    setDraggingPlayer(null);
    setDragOverTile(null);
    document.body.classList.remove('dragging-player');
  }

  function handleDragOver(e: React.DragEvent, key: string) {
    if (validDropTargets.has(key)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setDragOverTile(key);
    }
  }

  function handleDragLeave() {
    setDragOverTile(null);
  }

  function handleDrop(e: React.DragEvent, key: string) {
    e.preventDefault();
    const direction = validDropTargets.get(key);
    
    if (draggingPlayer && direction && onMovePlayer) {
      onMovePlayer(draggingPlayer.id, direction);
    }
    
    setDraggingPlayer(null);
    setDragOverTile(null);
    document.body.classList.remove('dragging-player');
  }

  function handleTileClick(tile: Tile | undefined, playersHere: (PlayerData & PlayerPosition)[], key: string) {
    // Tile details should be accessible even when players are standing on it.
    // Player selection is handled by clicking the player token itself.
    if (tile && onTileClick) {
      onTileClick(tile);
    } else if (playersHere.length > 0 && onPlayerClick) {
      onPlayerClick(playersHere[0].id);
    }
  }

  function handlePlayerTokenClick(e: React.MouseEvent, playerId: number) {
    e.stopPropagation();
    onPlayerClick?.(playerId);
  }

  const gridCells: React.ReactNode[] = [];
  for (let y = 0; y < gridHeight; y++) {
    for (let x = 0; x < gridWidth; x++) {
      const key = `${x},${y}`;
      const tile = tileMap.get(key);
      const playersHere = playerMap.get(key) || [];
      const isSelected = playersHere.some(p => p.id === selectedPlayerId);
      const isValidTarget = validDropTargets.has(key);
      const isDragOver = dragOverTile === key;
      const isDraggingFrom = draggingPlayer && 
        draggingPlayer.x === x && 
        draggingPlayer.y === y;

      const classes = ['tile'];
      if (tile) {
        classes.push('explored');
      } else {
        classes.push('fog');
      }
      if (playersHere.length) {
        classes.push('has-player');
      }
      if (isSelected) {
        classes.push('selected');
      }
      if (isValidTarget) {
        classes.push('drop-target');
      }
      if (isDragOver) {
        classes.push('drag-over');
      }
      if (isDraggingFrom) {
        classes.push('dragging-from');
      }

      gridCells.push(
        <div
          key={key}
          className={classes.join(' ')}
          style={{ gridColumn: x + 1, gridRow: y + 1 }}
          onClick={() => handleTileClick(tile, playersHere, key)}
          onDragOver={(e) => handleDragOver(e, key)}
          onDragLeave={handleDragLeave}
          onDrop={(e) => handleDrop(e, key)}
        >
          {playersHere.length > 0 && (
            <div className="player-tokens">
              {playersHere.map((p) => {
                const isDragging = draggingPlayer?.id === p.id;
                return (
                  <span 
                    key={p.id} 
                    className={`player-token ${p.id === selectedPlayerId ? 'selected' : ''} ${isDragging ? 'dragging' : ''}`}
                    title={`${p.name} - Drag to move`}
                    draggable
                    onClick={(e) => handlePlayerTokenClick(e, p.id)}
                    onDragStart={(e) => handleDragStart(e, p)}
                    onDragEnd={handleDragEnd}
                  >
                    {p.color}
                  </span>
                );
              })}
            </div>
          )}
          {tile && !playersHere.length && (
            <span className="floor-marker">·</span>
          )}
          {tile?.doors && tile.doors.length > 0 && (
            <div className="doors">
              {tile.doors.map((d) => (
                <div key={d} className={`door ${d}`} />
              ))}
            </div>
          )}
        </div>
      );
    }
  }

  return (
    <div className="map-panel">
      <div className="map-header">
        <span className="map-title">Maze Map</span>
        <span className="map-stats">
          {tiles.length} tiles revealed
        </span>
      </div>
      <div className="map-container">
        <div
          className="maze-grid"
          style={{
            gridTemplateColumns: `repeat(${gridWidth}, 36px)`,
            gridTemplateRows: `repeat(${gridHeight}, 36px)`,
          }}
        >
          {gridCells}
        </div>
      </div>
      <div className="map-legend">
        <span className="legend-item">
          <span className="legend-dot explored"></span> Explored
        </span>
        <span className="legend-item">
          <span className="legend-dot fog"></span> Unknown
        </span>
        <span className="legend-item">
          <span className="legend-door"></span> Door
        </span>
        <span className="legend-item drag-hint">
          🖐️ Drag players to move
        </span>
      </div>
    </div>
  );
}

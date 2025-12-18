'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { trpc } from '../lib/trpc';
import { Header } from '../components/Header';
import { PlayersPanel } from '../components/PlayersPanel';
import { MazeMap } from '../components/MazeMap';
import { HistoryPanel } from '../components/HistoryPanel';
import { TileDetail } from '../components/TileDetail';
import { NewGameModal } from '../components/NewGameModal';
import { EditPlayerModal } from '../components/EditPlayerModal';
import type { Tile, PlayerData, PlayerPosition } from '../lib/validators';

interface MazeState {
  initialized: boolean;
  maze?: {
    config: {
      gridWidth: number;
      gridHeight: number;
      tileSize: number;
      players: Array<{ id?: number; name: string; color: string }>;
    };
    players: Array<any>;
    nodes: Array<{
      id: string;
      x: number;
      y: number;
      tileTemplate?: any;
      tileTemplateId?: string;
      rotation?: number;
    }>;
    moveHistory: Array<any>;
  };
}
import * as React from 'react';
import { createNewGameAction, updatePlayerAction, removePlayerAction, addPlayerAction } from '../actions/game';

function isError(obj: unknown): obj is { error: string } {
  return typeof obj === 'object' && obj !== null && 'error' in obj;
}

function LoadingFallback() {
  return (
    <div className="panel" style={{ gridColumn: '1 / -1' }}>
      <div className="panel-header">Loading...</div>
      <div className="panel-body center-content">
        <p className="text-muted">Connecting to server...</p>
      </div>
    </div>
  );
}

export default function GamePage() {
  const params = useParams();
  const router = useRouter();
  const gameId = params.gameId as string;

  const [selectedTile, setSelectedTile] = useState<Tile | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);
  const [showNewGame, setShowNewGame] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<(PlayerData & Partial<PlayerPosition>) | null>(null);

  // Single subscription for all game data
  const { data: gameData } = trpc.subscribe.useSubscription({ gameId }, {
    onData: (data) => {
      console.log('[Subscription] Received update:', data);
    },
    onError: (error) => {
      console.error('[Subscription] Error:', error);
    },
  });

  // Extract data from subscription
  const mazeState = (gameData?.maze_state?.initialized ? gameData.maze_state : null) as MazeState | null;
  const playersDataObj = gameData?.players as { players: { id: number; name: string; color: string }[] } | null;
  const hasError = !mazeState || isError(mazeState);
  const connected = !!gameData;
  const gameActive = mazeState?.initialized ?? false;

  // Mutations
  const newGameMutation = trpc.newGame.useMutation({
    onSuccess: () => {
      setShowNewGame(false);
      setSelectedPlayerId(null);
    },
  });

  const moveMutation = trpc.move.useMutation();

  const addPlayerMutation = trpc.addPlayer.useMutation();
  const updatePlayerMutation = trpc.updatePlayer.useMutation();
  const removePlayerMutation = trpc.removePlayer.useMutation();

  // Extract data from new serialized format
  const config = mazeState?.maze?.config;
  const players = mazeState?.maze?.players || [];
  // Convert nodes with tileTemplate to tiles array
  const tiles: Tile[] = mazeState?.maze?.nodes
    ?.filter((node): node is typeof node & { rotation: number } => 
      (node.tileTemplate || node.tileTemplateId) !== undefined
    )
    .map(node => ({
      id: node.id,
      x: node.x,
      y: node.y,
      tileTemplateId: (node.tileTemplateId || node.tileTemplate?.id) as string,
      rotation: node.rotation ?? 0,
    })) || [];

  // Keyboard controls
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    const keyMap: Record<string, 'north' | 'south' | 'east' | 'west'> = {
      'ArrowUp': 'north',
      'ArrowDown': 'south',
      'ArrowLeft': 'west',
      'ArrowRight': 'east',
      'w': 'north',
      's': 'south',
      'a': 'west',
      'd': 'east',
    };

    if (keyMap[e.key] && selectedPlayerId !== null) {
      e.preventDefault();
      moveMutation.mutate({ gameId, playerId: selectedPlayerId, direction: keyMap[e.key] });
    }

    if (e.key === 'Escape') {
      setSelectedTile(null);
      setSelectedPlayerId(null);
    }
  }, [gameId, selectedPlayerId, moveMutation]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const handlePlayerClick = (playerId: number | null) => {
    if (playerId === null) {
      setSelectedPlayerId(null);
    } else {
      setSelectedPlayerId(prev => prev === playerId ? null : playerId);
    }
  };

  const handleMovePlayer = (playerId: number, direction: 'north' | 'south' | 'east' | 'west') => {
    moveMutation.mutate({ gameId, playerId, direction });
  };

  const handleNewGame = useCallback(async (formData: FormData) => {
    try {
      const width = parseInt(formData.get('width') as string) || 8;
      const height = parseInt(formData.get('height') as string) || 8;
      const playerCount = parseInt(formData.get('players') as string) || 4;
      
      await newGameMutation.mutateAsync({ gameId, width, height, players: playerCount });
      setShowNewGame(false);
      setSelectedPlayerId(null);
    } catch (error) {
      console.error('Failed to create new game:', error);
      alert(`Failed to create new game: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [gameId, newGameMutation]);

  const handleUpdatePlayer = useCallback(async (formData: FormData) => {
    try {
      const id = parseInt(formData.get('id') as string);
      const name = formData.get('name') as string;
      const color = formData.get('color') as string;
      
      await updatePlayerMutation.mutateAsync({ gameId, id, name, color });
      setEditingPlayer(null);
    } catch (error) {
      console.error('Failed to update player:', error);
      alert(`Failed to update player: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [gameId, updatePlayerMutation]);

  const handleRemovePlayer = useCallback(async () => {
    if (!editingPlayer) return;
    try {
      await removePlayerMutation.mutateAsync({ gameId, id: editingPlayer.id });
      setEditingPlayer(null);
      if (selectedPlayerId === editingPlayer.id) {
        setSelectedPlayerId(null);
      }
    } catch (error) {
      console.error('Failed to remove player:', error);
      alert(`Failed to remove player: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [gameId, editingPlayer, selectedPlayerId, removePlayerMutation]);

  const handleAddPlayer = useCallback(async () => {
    try {
      await addPlayerMutation.mutateAsync({ gameId });
    } catch (error) {
      console.error('Failed to add player:', error);
      alert(`Failed to add player: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [gameId, addPlayerMutation]);

  return (
    <Suspense fallback={<LoadingFallback />}>
      <Header 
        connected={connected} 
        onNewGame={() => setShowNewGame(true)}
        gameActive={gameActive}
        onBackHome={() => router.push('/')}
      />
      
      <div className="container">
        {hasError ? (
          <div className="panel" style={{ gridColumn: '1 / -1' }}>
            <div className="panel-header">Welcome to The Marsh Maze</div>
            <div className="panel-body center-content">
              <p className="text-muted">No expedition in progress</p>
              <button className="btn btn-primary" onClick={() => setShowNewGame(true)}>
                Begin Expedition
              </button>
            </div>
          </div>
        ) : (
          <>
            <PlayersPanel
              players={playersDataObj?.players || []}
              selectedPlayerId={selectedPlayerId}
              onSelectPlayer={handlePlayerClick}
              onEditPlayer={setEditingPlayer}
              onAddPlayer={handleAddPlayer}
              gameActive={gameActive}
            />

            {config && (
              <MazeMap
                config={config as any}
                players={players.filter((p): p is PlayerData & PlayerPosition => 
                  p.x !== undefined && p.y !== undefined
                )}
                tiles={tiles}
                selectedPlayerId={selectedPlayerId}
                onTileClick={setSelectedTile}
                onPlayerClick={handlePlayerClick}
                onMovePlayer={handleMovePlayer}
              />
            )}

            <HistoryPanel history={mazeState?.maze?.moveHistory || []} />
          </>
        )}
      </div>
      
      {selectedTile && mazeState && (
        <TileDetail
          tile={selectedTile}
          players={players.filter(
            (p) => p.x === selectedTile.x && p.y === selectedTile.y
          )}
          onClose={() => setSelectedTile(null)}
        />
      )}

      {showNewGame && (
        <NewGameModal
          onSubmit={handleNewGame}
          onClose={() => setShowNewGame(false)}
        />
      )}

      {editingPlayer && (
        <EditPlayerModal
          player={editingPlayer}
          onSave={handleUpdatePlayer}
          onRemove={handleRemovePlayer}
          onClose={() => setEditingPlayer(null)}
        />
      )}
    </Suspense>
  );
}


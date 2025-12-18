import { useEffect, useState } from "react";
import * as React from 'react';
import { PlayersPanel } from "./PlayersPanel";
import { MazeMap } from "./MazeMap";
import { HistoryPanel } from "./HistoryPanel";
import trpc from "../lib/trpc";

export function GamePanel() {
    const [selectedTile, setSelectedTile] = useState<Tile | null>(null);
    const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);


    const handlePlayerClick = (playerId: number) => {
        setSelectedPlayerId(prev => prev === playerId ? null : playerId);
    };

    const moveMutation = trpc.move.useMutation({});
    // Keyboard controls
    const handleKeyDown = (e: KeyboardEvent) => {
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
            moveMutation.mutate({ playerId: selectedPlayerId, direction: keyMap[e.key] });
        }

        if (e.key === 'Escape') {
            setSelectedTile(null);
        }
    };

    useEffect(() => {
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleKeyDown]);


    const { data: gameData, error: gameError } = trpc.game.useQuery(undefined, {
        suspense: true,
    });

    const { data: playersData, error: playersError } = trpc.players.list.useQuery(undefined, {
        suspense: true,
    });

    const hasError = gameError || playersError;

    const gameState = gameData?.data;
    const players = playersData?.data;
    const config = gameState?.maze?.config;
    const tiles = gameState?.maze?.tiles;
    const moveHistory = gameState?.maze?.moveHistory;

    return (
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
            ) : (<>
                <PlayersPanel
                    players={players.length > 0 ? players : (playersDataObj?.players || [])}
                    selectedPlayerId={selectedPlayerId}
                    onSelectPlayer={setSelectedPlayerId}
                    onEditPlayer={setEditingPlayer}
                    onAddPlayer={() => addPlayerMutation.mutate()}
                    gameActive={gameActive}
                />

                {config && (
                    <MazeMap
                        config={config}
                        players={players}
                        selectedPlayerId={selectedPlayerId}
                        tilesData={undefined}
                        onTileClick={setSelectedTile}
                        onPlayerClick={handlePlayerClick}
                        onMovePlayer={handleMovePlayer}
                    />
                )}

                <HistoryPanel history={mazeState?.maze?.moveHistory || []} />
            </>)}
        </div>


    );
}
'use client';

import { useState } from 'react';
import { trpc } from './lib/trpc';
import { useRouter } from 'next/navigation';
import * as React from 'react';

export default function Home() {
  const [isCreating, setIsCreating] = useState(false);
  const [newGameName, setNewGameName] = useState('');
  const router = useRouter();

  const { data: gamesData, isLoading, refetch } = trpc.listGames.useQuery();
  const createGameMutation = trpc.createGame.useMutation({
    onSuccess: (data) => {
      router.push(`/${data.gameId}`);
    },
  });
  const deleteGameMutation = trpc.deleteGame.useMutation({
    onSuccess: () => {
      refetch();
    },
  });

  const handleCreateGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGameName.trim()) return;
    
    createGameMutation.mutate({ name: newGameName.trim() });
  };

  const games = gamesData?.games || [];

  return (
    <div className="home-container">
      <div className="home-content">
        <h1 className="home-title">The Marsh Maze</h1>
        <p className="home-subtitle">Explore procedurally generated swamp dungeons</p>

        <div className="home-actions">
          {!isCreating ? (
            <>
              <button 
                className="btn btn-primary btn-large"
                onClick={() => setIsCreating(true)}
              >
                Create New Game
              </button>
              
              <button 
                className="btn btn-secondary btn-large"
                onClick={() => router.push('/auth/signin')}
              >
                Sign In
              </button>
            </>
          ) : (
            <form onSubmit={handleCreateGame} className="create-game-form">
              <input
                type="text"
                placeholder="Enter game name..."
                value={newGameName}
                onChange={(e) => setNewGameName(e.target.value)}
                autoFocus
                className="game-name-input"
              />
              <div className="form-actions">
                <button 
                  type="button" 
                  className="btn btn-secondary"
                  onClick={() => {
                    setIsCreating(false);
                    setNewGameName('');
                  }}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  disabled={!newGameName.trim() || createGameMutation.isPending}
                >
                  {createGameMutation.isPending ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          )}
        </div>

        {games.length > 0 && (
          <div className="games-list">
            <h2 className="games-list-title">Your Games</h2>
            <div className="games-grid">
              {games.map((game) => (
                <div key={game.id} className="game-card">
                  <div 
                    className="game-card-content"
                    onClick={() => router.push(`/${game.id}`)}
                  >
                    <h3 className="game-card-title">{game.name}</h3>
                    <div className="game-card-stats">
                      <span>{game.playerCount} players</span>
                      <span>•</span>
                      <span>{game.tilesRevealed} tiles revealed</span>
                    </div>
                    <div className="game-card-date">
                      Last played: {new Date(game.lastPlayedAt).toLocaleDateString()}
                    </div>
                  </div>
                  <button
                    className="game-card-delete"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Delete "${game.name}"?`)) {
                        deleteGameMutation.mutate({ gameId: game.id });
                      }
                    }}
                    title="Delete game"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {isLoading && (
          <div className="loading-message">Loading games...</div>
        )}
      </div>

      <style jsx>{`
        .home-container {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--bg-dark);
          padding: 2rem;
        }

        .home-content {
          max-width: 800px;
          width: 100%;
          text-align: center;
        }

        .home-title {
          font-size: 4rem;
          font-family: var(--font-header);
          color: var(--text-bright);
          margin-bottom: 0.5rem;
          text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.5);
        }

        .home-subtitle {
          font-size: 1.5rem;
          color: var(--text-dim);
          margin-bottom: 3rem;
        }

        .home-actions {
          display: flex;
          flex-direction: column;
          gap: 1rem;
          align-items: center;
          margin-bottom: 3rem;
        }

        .btn-large {
          padding: 1rem 3rem;
          font-size: 1.25rem;
          min-width: 300px;
        }

        .create-game-form {
          width: 100%;
          max-width: 400px;
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }

        .game-name-input {
          padding: 1rem;
          font-size: 1.125rem;
          border: 2px solid var(--border-subtle);
          border-radius: 8px;
          background: var(--bg-panel);
          color: var(--text-bright);
          width: 100%;
        }

        .game-name-input:focus {
          outline: none;
          border-color: var(--accent-teal);
        }

        .form-actions {
          display: flex;
          gap: 1rem;
          justify-content: center;
        }

        .games-list {
          margin-top: 4rem;
        }

        .games-list-title {
          font-size: 2rem;
          font-family: var(--font-header);
          color: var(--text-bright);
          margin-bottom: 1.5rem;
        }

        .games-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          gap: 1.5rem;
        }

        .game-card {
          position: relative;
          background: var(--bg-panel);
          border: 2px solid var(--border-subtle);
          border-radius: 12px;
          padding: 1.5rem;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .game-card:hover {
          border-color: var(--accent-teal);
          transform: translateY(-2px);
        }

        .game-card-content {
          text-align: left;
        }

        .game-card-title {
          font-size: 1.5rem;
          font-family: var(--font-header);
          color: var(--text-bright);
          margin-bottom: 0.75rem;
        }

        .game-card-stats {
          display: flex;
          gap: 0.5rem;
          color: var(--text-muted);
          font-size: 0.875rem;
          margin-bottom: 0.5rem;
        }

        .game-card-date {
          color: var(--text-dim);
          font-size: 0.75rem;
        }

        .game-card-delete {
          position: absolute;
          top: 0.5rem;
          right: 0.5rem;
          width: 32px;
          height: 32px;
          border-radius: 50%;
          border: none;
          background: var(--bg-dark);
          color: var(--text-dim);
          font-size: 1.5rem;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          transition: all 0.2s ease;
        }

        .game-card:hover .game-card-delete {
          opacity: 1;
        }

        .game-card-delete:hover {
          background: var(--accent-rust);
          color: var(--text-bright);
        }

        .loading-message {
          color: var(--text-muted);
          margin-top: 2rem;
        }
      `}</style>
    </div>
  );
}

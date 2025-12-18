import { useState } from 'react';
import * as React from 'react';

interface NewGameModalProps {
  onSubmit: (formData: FormData) => Promise<void>;
  onClose: () => void;
}

export function NewGameModal({ onSubmit, onClose }: NewGameModalProps) {
  const [width, setWidth] = useState(8);
  const [height, setHeight] = useState(8);
  const [players, setPlayers] = useState(4);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    await onSubmit(formData);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">Begin New Expedition</div>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Map Width</label>
            <input
              type="number"
              name="width"
              value={width}
              onChange={(e) => setWidth(parseInt(e.target.value) || 8)}
              min={5}
              max={50}
            />
          </div>
          <div className="form-group">
            <label>Map Height</label>
            <input
              type="number"
              name="height"
              value={height}
              onChange={(e) => setHeight(parseInt(e.target.value) || 8)}
              min={5}
              max={30}
            />
          </div>
          <div className="form-group">
            <label>Adventurers</label>
            <input
              type="number"
              name="players"
              value={players}
              onChange={(e) => setPlayers(parseInt(e.target.value) || 4)}
              min={1}
              max={10}
            />
            <span className="form-hint">Max: 10 (add more in Players panel)</span>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel  
            </button>
            <button type="submit" className="btn btn-primary">
              Begin Expedition
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


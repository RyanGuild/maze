import * as React from 'react';
import { useState } from 'react';
import type { Player } from '../types';

const colors = ['🔴', '🔵', '🟢', '🟡', '🟣', '🟠', '⚪', '🟤', '🩷', '🩵'];

interface EditPlayerModalProps {
  player: Player;
  onSave: (formData: FormData) => Promise<void>;
  onRemove: () => Promise<void>;
  onClose: () => void;
}

export function EditPlayerModal({ 
  player, 
  onSave, 
  onRemove,
  onClose 
}: EditPlayerModalProps) {
  const [name, setName] = useState(player.name);
  const [color, setColor] = useState(player.color);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData();
    formData.set('id', player.id.toString());
    formData.set('name', name);
    formData.set('color', color);
    await onSave(formData);
  };

  const handleRemove = async () => {
    await onRemove();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">Edit Adventurer</div>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Name</label>
            <input 
              type="text" 
              name="name" 
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div className="form-group">
            <label>Token</label>
            <div className="color-picker">
              {colors.map(c => (
                <button
                  key={c}
                  type="button"
                  className={`color-option ${c === color ? 'selected' : ''}`}
                  onClick={() => setColor(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-danger" onClick={handleRemove}>
              Remove
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
import { useEffect, useRef, useState } from 'react';
import * as React from 'react';

interface EncounterResult {
  success: boolean;
  criticalSuccess: boolean;
  roll: number;
  dc: number;
  encounterType?: 'harmless' | 'hazard' | 'creature';
  encounterTypeRoll?: number;
  description?: string;
}
const ICONS: Record<string, string> = {
  harmless: '🌿',
  hazard: '⚠️',
  creature: '👹',
};

const TITLES: Record<string, string> = {
  harmless: 'Curious Discovery',
  hazard: 'Danger!',
  creature: 'Encounter!',
};

import { useSearchParams, useRouter} from 'next/navigation';
import ENCOUNTER_DATA from '../data/encounters.json' assert { type: 'json' };
import type { MoveEncounter } from '../lib/validators';

export function EncounterModal() {

  const searchParams = useSearchParams();
  const router = useRouter();
  const encounter = searchParams.get('encounter');
  if (!encounter) {
    return null;
  }



  const encounterData = ENCOUNTER_DATA[encounter] satisfies MoveEncounter;

  const modalRef = useRef<HTMLDivElement | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const type = encounterData.encounterType || 'harmless';
  const icon = ICONS[type] || '⚔️';
  const title = TITLES[type] || 'Encounter!';
  const hasDetails = Boolean(encounterData.description && encounterData.description.trim().length > 0);

  useEffect(() => {
    // Ensure keyboard shortcuts work immediately when the modal appears.
    modalRef.current?.focus();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    const isTypingTarget =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      Boolean(target?.isContentEditable);

    if (e.key === 'Escape' || (e.key === 'Backspace' && !isTypingTarget)) {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (hasDetails && !showDetails) {
        setShowDetails(true);
      } else {
        onClose();
      }
    }
  };

  return (
    <div className="modal-overlay" onClick={() => router.replace('/')}>
      <div
        ref={modalRef}
        className="modal encounter-modal"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onClick={e => e.stopPropagation()}
      >
        <div className="encounter-icon">{icon}</div>
        <h2 className="encounter-title">
          {encounterData.criticalSuccess ? 'Critical! ' : ''}{title}
        </h2>
        <div className="encounter-roll">
          Rolled {encounterData.roll} vs DC {encounterData.dc}
          {encounterData.encounterTypeRoll && ` (type: ${encounterData.encounterTypeRoll})`}
        </div>
        {hasDetails && showDetails && (
          <div className="encounter-description">
            {encounterData.description}
          </div>
        )}
        {encounterData.criticalSuccess && (
          <div className="encounter-note">
            Two encounters triggered!
          </div>
        )}
        <div className="modal-actions">
          {hasDetails && !showDetails && (
            <button
              className="btn btn-secondary"
              onClick={() => setShowDetails(true)}
            >
              Show details (Enter)
            </button>
          )}
          <button className="btn btn-primary" onClick={onClose}>
            {hasDetails && !showDetails ? 'Continue (Esc)' : 'Continue (Enter/Esc)'}
          </button>
        </div>
      </div>
    </div>
  );
}


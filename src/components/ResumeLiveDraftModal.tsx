import React from 'react';
import { Dumbbell, Play, Trash2 } from 'lucide-react';
import { LiveDraft } from '../utils/liveDraft';
import { formatMinSec } from '../utils/workoutTime';
import { SheetButton } from './workout/WorkoutSheet';

interface ResumeLiveDraftModalProps {
  draft: LiveDraft;
  onResume: () => void;
  onDiscard: () => void;
}

// Proposed at startup when a live session was interrupted (app closed, phone locked then killed)
export const ResumeLiveDraftModal: React.FC<ResumeLiveDraftModalProps> = ({ draft, onResume, onDiscard }) => {
  const doneSets = draft.exercises.reduce((total, ex) => total + ex.sets.filter((s) => s.completed).length, 0);
  const plural = doneSets > 1 ? 's' : '';

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resume-draft-title"
    >
      <div className="w-full max-w-sm bg-[#161616] border border-white/10 rounded-3xl p-5 space-y-4 shadow-2xl text-center text-white">
        <div className="w-12 h-12 rounded-full bg-[#0088FF]/10 border border-[#0088FF]/30 text-[#0088FF] flex items-center justify-center mx-auto">
          <Dumbbell className="w-6 h-6" />
        </div>

        <div className="space-y-1">
          <h3 id="resume-draft-title" className="text-base font-black uppercase">
            Séance en cours retrouvée
          </h3>
          <p className="text-xs text-[#A7A7A7]">
            « {draft.title} » n'a pas été terminée : {formatMinSec(draft.elapsedSeconds)} de séance, {doneSets} série{plural} validée
            {plural}. Tu peux la reprendre là où tu t'étais arrêté.
          </p>
        </div>

        <div className="space-y-2 pt-1">
          <SheetButton variant="primary" onClick={onResume} autoFocus className="w-full">
            <Play className="w-4 h-4" />
            Reprendre la séance
          </SheetButton>
          <SheetButton onClick={onDiscard} className="w-full">
            <Trash2 className="w-4 h-4" />
            Abandonner cette séance
          </SheetButton>
        </div>
      </div>
    </div>
  );
};

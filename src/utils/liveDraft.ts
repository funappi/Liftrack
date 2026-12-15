import { Workout, WorkoutExerciseSession } from '../types';
import { saveJSON } from './storage';

// A live session survives a closed tab, a phone lock or an app kill: the draft is rewritten on every change
// and removed when the session is finished or abandoned.

const LIVE_DRAFT_KEY = 'volt_live_draft';

export interface LiveDraft {
  workout: Workout;
  title: string;
  elapsedSeconds: number;
  exercises: WorkoutExerciseSession[];
  sessionNotes: string;
  savedAt: string;
}

export const saveLiveDraft = (draft: LiveDraft): void => saveJSON(LIVE_DRAFT_KEY, draft);

export const clearLiveDraft = (): void => {
  try {
    localStorage.removeItem(LIVE_DRAFT_KEY);
  } catch {
    // ignore
  }
};

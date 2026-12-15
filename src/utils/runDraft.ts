import { loadJSON, saveJSON } from './storage';
import type { GpsPoint, PaceSample, RunClock } from './run';

// Une course survit à une appli fermée : le brouillon est réécrit toutes les ~5 s et à chaque km / pause,
// puis effacé à la fin ou à l'abandon. Le temps où l'appli était fermée compte comme une PAUSE.

const RUN_DRAFT_KEY = 'volt_run_draft';

export interface RunDraft {
  clock: RunClock;
  targetKm: number | null;
  targetSec: number | null;
  gps: boolean;
  sound: boolean;
  distanceM: number;
  /** Temps écoulé (s) à chaque kilomètre complet */
  marks: number[];
  lastPoint: GpsPoint | null;
  samples: PaceSample[];
  /** Horodatage (ms) de la dernière écriture */
  savedAt: number;
}

export const saveRunDraft = (draft: RunDraft): void => saveJSON(RUN_DRAFT_KEY, draft);

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Brouillon lu et validé ; null s'il n'existe pas ou s'il est illisible */
export const loadRunDraft = (): RunDraft | null => {
  const d = loadJSON<Partial<RunDraft> | null>(RUN_DRAFT_KEY, null);
  if (!d || typeof d !== 'object') return null;
  const clock = d.clock;
  if (!clock || !isNum(clock.accumMs) || !(clock.runningSince === null || isNum(clock.runningSince))) return null;
  if (!isNum(d.distanceM) || !isNum(d.savedAt) || !Array.isArray(d.marks) || !d.marks.every(isNum)) return null;
  return {
    clock,
    targetKm: isNum(d.targetKm) ? d.targetKm : null,
    targetSec: isNum(d.targetSec) ? d.targetSec : null,
    gps: Boolean(d.gps),
    sound: d.sound !== false,
    distanceM: d.distanceM,
    marks: d.marks,
    lastPoint: null, // jamais repris : le premier point après reprise sert de nouvelle référence
    samples: [],
    savedAt: d.savedAt,
  };
};

export const hasRunDraft = (): boolean => loadRunDraft() !== null;

export const clearRunDraft = (): void => {
  try {
    localStorage.removeItem(RUN_DRAFT_KEY);
  } catch {
    // ignore
  }
};

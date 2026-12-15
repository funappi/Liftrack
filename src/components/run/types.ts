import type { ThemeMode } from '../../types';

// Contrat entre les écrans du mode course (réglage → course → bilan)

/** Réglages choisis avant le départ */
export interface RunConfig {
  targetDistanceKm: number;
  targetDurationSec: number;
  /** Mesurer la distance avec le GPS */
  useGps: boolean;
  /** Son et vibration à chaque kilomètre */
  sound: boolean;
}

/** Résultat brut d'une course terminée, avant enregistrement */
export interface RunResult {
  durationSec: number;
  distanceKm: number;
  /** Durée de chaque kilomètre complet, en secondes */
  splitsSec: number[];
  /** true si la distance vient du GPS */
  gps: boolean;
}

export interface RunScreenProps {
  theme?: ThemeMode;
}

import React, { useState } from 'react';
import { CompletedSession, todayISO } from '../../data/model';
import { loadRunDraft, clearRunDraft, RunDraft } from '../../utils/runDraft';
import { estimateRunKcal, formatKm } from '../../utils/run';
import { RunSetup } from './RunSetup';
import { RunLive } from './RunLive';
import { RunSummary } from './RunSummary';
import type { RunConfig, RunResult, RunScreenProps } from './types';

// Mode course : réglage → course en direct → bilan. Chaque phase est un écran plein écran.

interface RunViewProps extends RunScreenProps {
  /** Poids actuel (kg), pour estimer les kcal */
  weightKg: number;
  /** Reprendre la course interrompue (brouillon) au lieu d'en préparer une nouvelle */
  resume?: boolean;
  /** Objectif de la dernière course, proposé par défaut */
  initial?: { distanceKm: number; durationSec: number };
  onFinish: (session: Omit<CompletedSession, 'id'>) => void;
  onExit: () => void;
}

type Phase =
  | { name: 'setup' }
  | { name: 'live'; config: RunConfig; draft: RunDraft | null }
  | { name: 'summary'; config: RunConfig; result: RunResult };

const gpsAvailable = (): boolean => typeof navigator !== 'undefined' && 'geolocation' in navigator;

const configFromDraft = (d: RunDraft): RunConfig => ({
  targetDistanceKm: d.targetKm ?? 0,
  targetDurationSec: d.targetSec ?? 0,
  useGps: d.gps,
  sound: d.sound,
});

export const RunView: React.FC<RunViewProps> = ({ theme, weightKg, resume = false, initial, onFinish, onExit }) => {
  const [phase, setPhase] = useState<Phase>(() => {
    if (resume) {
      const draft = loadRunDraft();
      if (draft) return { name: 'live', config: configFromDraft(draft), draft };
    }
    return { name: 'setup' };
  });

  if (phase.name === 'setup') {
    return (
      <RunSetup
        theme={theme}
        initial={initial}
        gpsAvailable={gpsAvailable()}
        onStart={(config) => setPhase({ name: 'live', config, draft: null })}
        onCancel={onExit}
      />
    );
  }

  if (phase.name === 'live') {
    return (
      <RunLive
        theme={theme}
        config={phase.config}
        resumeDraft={phase.draft}
        onEnd={(result) => setPhase({ name: 'summary', config: phase.config, result })}
        onAbandon={() => {
          clearRunDraft();
          onExit();
        }}
      />
    );
  }

  const { config, result } = phase;
  return (
    <RunSummary
      theme={theme}
      config={config}
      result={result}
      weightKg={weightKg}
      onSave={(final) => {
        onFinish({
          date: todayISO(),
          source: 'app',
          title: `Course ${formatKm(final.distanceKm)} km`,
          durationSec: final.durationSec,
          kcal: estimateRunKcal(weightKg, final.distanceKm),
          volumeKg: 0,
          run: {
            distanceKm: final.distanceKm,
            splitsSec: final.splitsSec,
            targetDistanceKm: config.targetDistanceKm,
            targetDurationSec: config.targetDurationSec,
            gps: final.gps,
          },
        });
      }}
      onDiscard={() => {
        clearRunDraft();
        onExit();
      }}
    />
  );
};

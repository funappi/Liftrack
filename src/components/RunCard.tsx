import React, { useMemo } from 'react';
import { Footprints, Play, RotateCcw } from 'lucide-react';
import { ThemeMode } from '../types';
import { useVoltData } from '../data/VoltDataContext';
import { formatShortDate } from '../data/model';
import { hasRunDraft } from '../utils/runDraft';
import { averagePace, formatClock, formatKm, formatPace } from '../utils/run';

interface RunCardProps {
  theme?: ThemeMode;
  onStart: () => void;
  onResume: () => void;
}

// Bloc « Mode course » de l'onglet Exercice : lance une course, reprend une course interrompue
// et rappelle la dernière course enregistrée.
export const RunCard: React.FC<RunCardProps> = ({ theme, onStart, onResume }) => {
  const isLight = theme === 'warm-light';
  const { data } = useVoltData();
  const draftExists = hasRunDraft();

  const last = useMemo(() => {
    const runs = data.sessions.filter((s) => s.run);
    if (runs.length === 0) return null;
    return [...runs].sort((a, b) => a.date.localeCompare(b.date))[runs.length - 1];
  }, [data.sessions]);

  const lastPace = last?.run ? averagePace(last.durationSec, last.run.distanceKm) : null;

  const accent = isLight ? 'text-[#b85d38]' : 'text-[#EC4899]';
  const gradient = isLight
    ? 'bg-gradient-to-r from-[#c05a3e] to-[#d97706] hover:brightness-105 shadow-[#c05a3e]/30'
    : 'bg-gradient-to-r from-[#7C3AED] to-[#EC4899] hover:brightness-110 shadow-[#EC4899]/25';

  return (
    <div
      id="run-card"
      className={`p-4 sm:p-5 rounded-2xl space-y-3 relative overflow-hidden shadow-2xl border ${
        isLight
          ? 'bg-gradient-to-br from-[#fff7f0] via-[#faebe0] to-[#f4dfce] border-[#c05a3e]/30 shadow-[#c05a3e]/10'
          : 'bg-gradient-to-br from-[#0088FF]/15 via-[#181818] to-[#121212] border-[#0088FF]/40'
      }`}
    >
      <div className="flex items-center justify-between">
        <span className={`text-caption font-black uppercase tracking-wider flex items-center gap-1.5 ${accent}`}>
          <Footprints className="w-3.5 h-3.5" aria-hidden="true" />
          COURSE À PIED
        </span>
        <span
          className={`px-2.5 py-0.5 rounded-full text-2xs font-extrabold border ${
            isLight ? 'bg-[#c05a3e]/10 border-[#c05a3e]/30 text-[#b85d38]' : 'bg-[#0088FF]/20 border-[#0088FF]/40 text-[#0088FF]'
          }`}
        >
          MODE COURSE
        </span>
      </div>

      <div>
        <h3 className={`text-lg font-black uppercase tracking-tight ${isLight ? 'text-[#3d2317]' : 'text-white'}`}>
          Chrono et allure cible
        </h3>
        <p className={`text-xs mt-0.5 ${isLight ? 'text-[#7d5a47]' : 'text-[#A7A7A7]'}`}>
          Choisis une distance et une durée : l'appli calcule l'allure à tenir, chronomètre chaque kilomètre et te dit si tu es en avance ou en retard.
        </p>
      </div>

      {last?.run && (
        <div className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs num ${isLight ? 'bg-[#c05a3e]/10 text-[#3d2317]' : 'bg-white/5 text-white'}`}>
          <span className={isLight ? 'text-[#7d5a47]' : 'text-[#A7A7A7]'}>Dernière : {formatShortDate(last.date)}</span>
          <span className="font-black">
            {formatKm(last.run.distanceKm)} km · {formatClock(last.durationSec)}
            {lastPace ? ` · ${formatPace(lastPace)}/km` : ''}
          </span>
        </div>
      )}

      <div className={`grid gap-2 ${draftExists ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {draftExists && (
          <button
            type="button"
            id="btn-resume-run"
            onClick={onResume}
            className={`py-3.5 px-4 rounded-2xl font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer border transition-colors ${
              isLight ? 'border-[#c05a3e]/40 text-[#b85d38] hover:bg-[#c05a3e]/10' : 'border-[#0088FF]/50 text-[#0088FF] hover:bg-[#0088FF]/10'
            }`}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Reprendre</span>
          </button>
        )}
        <button
          type="button"
          id="btn-start-run"
          onClick={onStart}
          className={`py-3.5 px-4 rounded-2xl font-black text-sm uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] text-white ${gradient}`}
        >
          <Play className="w-4 h-4 fill-white" aria-hidden="true" />
          <span>{draftExists ? 'Nouvelle' : 'Lancer une course'}</span>
        </button>
      </div>
    </div>
  );
};

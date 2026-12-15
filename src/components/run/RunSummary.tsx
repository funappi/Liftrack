import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, Timer, Gauge, Flame, Route, CheckCircle2, XCircle, Target, Medal } from 'lucide-react';
import type { RunConfig, RunResult, RunScreenProps } from './types';
import {
  averagePace,
  estimateRunKcal,
  formatClock,
  formatDelta,
  formatKm,
  formatPace,
  parseKm,
  requiredPace,
  speedKmh,
} from '../../utils/run';

type RunSummaryProps = RunScreenProps & {
  config: RunConfig;
  result: RunResult;
  weightKg: number;
  onSave: (final: RunResult) => void;
  onDiscard: () => void;
};

export const RunSummary: React.FC<RunSummaryProps> = ({ theme, config, result, weightKg, onSave, onDiscard }) => {
  const isLight = theme === 'warm-light';
  const [distText, setDistText] = useState<string>(() => formatKm(result.distanceKm));
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#7C3AED', '#EC4899', '#00C6FF', '#FF512F'],
      });
    } catch {
      // Ignoré si le canvas est bloqué
    }
  }, []);

  const distance = parseKm(distText);
  const pace = distance !== null ? averagePace(result.durationSec, distance) : null;
  const speed = pace !== null ? speedKmh(pace) : 0;
  const kcal = distance !== null ? estimateRunKcal(weightKg, distance) : null;

  const targetPace = requiredPace(config.targetDistanceKm, config.targetDurationSec);

  // Comparaison à l'objectif : temps si la distance cible est atteinte, sinon allure moyenne
  const goal = useMemo(() => {
    if (distance === null) return null;
    if (distance >= config.targetDistanceKm) {
      const delta = result.durationSec - config.targetDurationSec;
      return { delta, held: delta <= 0, unit: '' };
    }
    if (pace === null || targetPace === null) return null;
    const delta = pace - targetPace;
    return { delta, held: delta <= 0, unit: ' /km' };
  }, [distance, pace, targetPace, config.targetDistanceKm, config.targetDurationSec, result.durationSec]);

  const bestIdx = useMemo(() => {
    if (result.splitsSec.length === 0) return -1;
    let best = 0;
    result.splitsSec.forEach((s, i) => {
      if (s < result.splitsSec[best]) best = i;
    });
    return best;
  }, [result.splitsSec]);

  const inputInvalid = distance === null;

  const card = isLight ? 'bg-[#f3dfcb] border-[#7d5a47]/20' : 'bg-[#181818] border-white/[0.06]';
  const mutedText = isLight ? 'text-[#7d5a47]' : 'text-[#A7A7A7]';
  const mainText = isLight ? 'text-[#3d2317]' : 'text-white';
  const accent = isLight ? 'text-[#c05a3e]' : 'text-[#EC4899]';
  const gradient = isLight ? 'from-[#c05a3e] to-[#d97706]' : 'from-[#7C3AED] to-[#EC4899]';

  return (
    <div
      className={`fixed inset-0 z-50 overflow-y-auto ${
        isLight ? 'bg-[#3d2317]/65 backdrop-blur-xl' : 'bg-black/90 backdrop-blur-2xl'
      }`}
    >
      <div className="max-w-lg mx-auto p-4 py-6 min-h-full flex flex-col justify-center">
        <div
          className={`w-full rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl relative overflow-hidden border ${
            isLight ? 'bg-[#faebe0] border-[#7d5a47]/20 text-[#3d2317]' : 'bg-[#121212] border-white/10 text-white'
          }`}
        >
          <div className="absolute -top-16 -left-16 w-48 h-48 bg-[#EC4899]/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -right-16 w-48 h-48 bg-[#7C3AED]/20 rounded-full blur-3xl pointer-events-none" />

          {/* Titre */}
          <div className="relative text-center space-y-2">
            <div className={`inline-flex w-16 h-16 rounded-2xl bg-gradient-to-tr ${gradient} items-center justify-center shadow-xl`}>
              <Trophy className="w-8 h-8 text-white" />
            </div>
            <h2 className={`text-2xl sm:text-3xl font-black tracking-tight uppercase ${mainText}`}>COURSE TERMINÉE</h2>
          </div>

          {/* Gros chiffres */}
          <div className="relative grid grid-cols-2 gap-2.5 text-left">
            <div className={`p-3 rounded-xl border space-y-0.5 ${card}`}>
              <span className={`text-2xs font-bold uppercase flex items-center gap-1 ${mutedText}`}>
                <Timer className={`w-3 h-3 ${accent}`} /> Temps total
              </span>
              <p className={`text-2xl font-black num ${mainText}`}>{formatClock(result.durationSec)}</p>
            </div>

            <div className={`p-3 rounded-xl border space-y-0.5 ${card} ${inputInvalid ? 'border-red-500/60' : ''}`}>
              <label htmlFor="run-summary-distance" className={`text-2xs font-bold uppercase flex items-center gap-1 ${mutedText}`}>
                <Route className={`w-3 h-3 ${accent}`} /> Distance (km)
              </label>
              <input
                id="run-summary-distance"
                type="text"
                inputMode="decimal"
                value={distText}
                onChange={(e) => setDistText(e.target.value)}
                aria-invalid={inputInvalid}
                className={`w-full bg-transparent text-2xl font-black num outline-none border-b border-dashed ${
                  isLight ? 'border-[#7d5a47]/40' : 'border-white/20'
                } ${mainText}`}
              />
            </div>

            <div className={`p-3 rounded-xl border space-y-0.5 ${card}`}>
              <span className={`text-2xs font-bold uppercase flex items-center gap-1 ${mutedText}`}>
                <Gauge className={`w-3 h-3 ${accent}`} /> Allure moyenne
              </span>
              <p className={`text-xl font-black num ${mainText}`}>
                {formatPace(pace ?? NaN)} <span className={`text-xs font-bold ${mutedText}`}>/km</span>
              </p>
            </div>

            <div className={`p-3 rounded-xl border space-y-0.5 ${card}`}>
              <span className={`text-2xs font-bold uppercase flex items-center gap-1 ${mutedText}`}>
                <Gauge className={`w-3 h-3 ${accent}`} /> Vitesse moyenne
              </span>
              <p className={`text-xl font-black num ${mainText}`}>
                {pace !== null ? speed.toFixed(1).replace('.', ',') : '--'}{' '}
                <span className={`text-xs font-bold ${mutedText}`}>km/h</span>
              </p>
            </div>

            <div className={`col-span-2 p-3 rounded-xl border space-y-0.5 ${card}`}>
              <span className={`text-2xs font-bold uppercase flex items-center gap-1 ${mutedText}`}>
                <Flame className={`w-3 h-3 ${accent}`} /> Énergie estimée
              </span>
              <p className={`text-xl font-black num ${mainText}`}>
                {kcal !== null ? kcal : '--'} <span className={`text-xs font-bold ${mutedText}`}>kcal</span>
              </p>
            </div>
          </div>

          <p className={`relative text-2xs ${inputInvalid ? 'text-red-500 font-bold' : mutedText}`}>
            {inputInvalid
              ? 'Distance invalide : saisis un nombre supérieur à 0 et inférieur ou égal à 300 km.'
              : 'Corrige la distance si besoin (tapis, GPS imprécis)'}
          </p>

          {/* Objectif */}
          <div className={`relative p-3 rounded-xl border flex items-center justify-between gap-3 ${card}`}>
            <div className="flex items-center gap-2 text-left min-w-0">
              <Target className={`w-4 h-4 shrink-0 ${accent}`} />
              <p className={`text-xs font-bold ${mainText}`}>
                Objectif {formatKm(config.targetDistanceKm)} km en {formatClock(config.targetDurationSec)}
              </p>
            </div>
            {goal && (
              <span
                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-2xs font-black uppercase border ${
                  goal.held
                    ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/40'
                    : 'bg-red-500/15 text-red-500 border-red-500/40'
                }`}
              >
                {goal.held ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                {goal.held ? 'Objectif tenu' : `${formatDelta(goal.delta)}${goal.unit} sur l'objectif`}
              </span>
            )}
          </div>

          {/* Splits */}
          <div className="relative space-y-2">
            <h3 className={`text-xs font-black uppercase tracking-widest ${accent}`}>Kilomètres</h3>
            {result.splitsSec.length === 0 ? (
              <p className={`text-xs text-center py-3 ${mutedText}`}>Aucun kilomètre complet enregistré</p>
            ) : (
              <div className={`rounded-xl border overflow-hidden ${card}`}>
                <div className={`grid grid-cols-[2.5rem_1fr_1fr_1fr] gap-2 px-3 py-2 text-2xs font-bold uppercase ${mutedText}`}>
                  <span>Km</span>
                  <span>Temps</span>
                  <span>Allure</span>
                  <span className="text-right">Écart</span>
                </div>
                {result.splitsSec.map((s, i) => {
                  const delta = targetPace !== null ? s - targetPace : null;
                  const isBest = i === bestIdx;
                  const deltaColor =
                    delta === null ? mutedText : delta <= 0 ? 'text-emerald-500' : 'text-red-500';
                  return (
                    <div
                      key={i}
                      className={`grid grid-cols-[2.5rem_1fr_1fr_1fr] gap-2 px-3 py-2 items-center text-sm num border-t ${
                        isLight ? 'border-[#7d5a47]/10' : 'border-white/[0.06]'
                      } ${isBest ? (isLight ? 'bg-[#d97706]/15' : 'bg-[#7C3AED]/20') : ''}`}
                    >
                      <span className={`font-black ${mainText}`}>{i + 1}</span>
                      <span className={`font-bold ${mainText}`}>
                        {formatClock(s)}
                        {isBest && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-500/20 text-amber-500 align-middle">
                            <Medal className="w-2.5 h-2.5" /> MEILLEUR
                          </span>
                        )}
                      </span>
                      <span className={mainText}>{formatPace(s)}</span>
                      <span className={`text-right font-bold ${deltaColor}`}>
                        {delta !== null ? formatDelta(delta) : '--'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="relative space-y-3">
            <button
              type="button"
              disabled={inputInvalid}
              onClick={() => {
                if (distance !== null) onSave({ ...result, distanceKm: distance });
              }}
              className={`w-full py-3.5 rounded-2xl bg-gradient-to-r ${gradient} text-white font-black uppercase tracking-wide shadow-xl active:scale-[0.98] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100`}
            >
              ENREGISTRER LA COURSE
            </button>

            {confirmDiscard ? (
              <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${card}`}>
                <span className={`text-xs font-bold ${mainText}`}>Abandonner cette course ?</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onDiscard}
                    className="px-3 py-1.5 rounded-lg bg-red-500 text-white text-xs font-black uppercase cursor-pointer active:scale-95"
                  >
                    Oui
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-black uppercase cursor-pointer active:scale-95 ${
                      isLight ? 'border-[#7d5a47]/30 text-[#3d2317]' : 'border-white/20 text-white'
                    }`}
                  >
                    Non
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDiscard(true)}
                className={`w-full py-2 text-xs font-bold cursor-pointer underline-offset-2 hover:underline ${mutedText}`}
              >
                Ne pas enregistrer
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, Flag, Square, MapPinOff, X, Check } from 'lucide-react';
import type { RunConfig, RunResult, RunScreenProps } from './types';
import type { RunDraft } from '../../utils/runDraft';
import { clearRunDraft, saveRunDraft } from '../../utils/runDraft';
import { audioSynth } from '../../utils/audioSynth';
import {
  accumulateGps,
  aheadBehindSec,
  averagePace,
  clockElapsedMs,
  clockIsRunning,
  clockPause,
  clockResume,
  clockStart,
  emptyGpsState,
  formatClock,
  formatKm,
  formatPace,
  kmCrossings,
  newClock,
  projectedFinishSec,
  remainingPace,
  requiredPace,
  splitsFromMarks,
  windowPace,
  type GpsPoint,
  type GpsState,
  type PaceSample,
  type RunClock,
} from '../../utils/run';

type RunLiveProps = RunScreenProps & {
  config: RunConfig;
  resumeDraft?: RunDraft | null;
  onEnd: (result: RunResult) => void;
  onAbandon: () => void;
};

const MAX_SAMPLES = 60;
const KM_TAP_GUARD_MS = 1000;
const DRAFT_SAVE_MS = 5000;

/** Vue affichée : copie des refs de travail, mise à jour par commit() */
interface View {
  clock: RunClock;
  marks: number[];
  distanceM: number;
  samples: PaceSample[];
}

export const RunLive: React.FC<RunLiveProps> = ({ theme, config, resumeDraft, onEnd, onAbandon }) => {
  const isLight = theme === 'warm-light';

  // État de départ : brouillon (en pause, le temps hors appli ne compte pas) ou course vierge
  const [init] = useState(() => {
    if (resumeDraft) {
      return {
        clock: clockPause(resumeDraft.clock, resumeDraft.savedAt),
        marks: resumeDraft.marks.slice(),
        distanceM: resumeDraft.distanceM,
      };
    }
    return { clock: newClock(), marks: [] as number[], distanceM: 0 };
  });

  const clockRef = useRef<RunClock>(init.clock);
  const marksRef = useRef<number[]>(init.marks);
  const distanceRef = useRef<number>(init.distanceM);
  const gpsStateRef = useRef<GpsState>({ ...emptyGpsState(), distanceM: init.distanceM });
  const samplesRef = useRef<PaceSample[]>([]);
  const lastGpsElapsedRef = useRef<number>(0);
  const lastKmTapRef = useRef<number>(0);
  const gpsFailedRef = useRef<boolean>(false);
  // true dès qu'un signal GPS a été reçu : une perte de signal passagère ne désactive alors pas le GPS
  const gpsFixSeenRef = useRef<boolean>(false);
  const endedRef = useRef<boolean>(false);
  const startedRef = useRef<boolean>(Boolean(resumeDraft));

  const hasGeo = typeof navigator !== 'undefined' && 'geolocation' in navigator && Boolean(navigator.geolocation);

  const [view, setView] = useState<View>({
    clock: init.clock,
    marks: init.marks,
    distanceM: init.distanceM,
    samples: [],
  });
  const [now, setNow] = useState(() => Date.now());
  const [count, setCount] = useState<number | null>(resumeDraft ? null : 3);
  const [gpsFailed, setGpsFailed] = useState(false);
  const [resumeNotice, setResumeNotice] = useState(Boolean(resumeDraft));
  const [confirm, setConfirm] = useState<'end' | 'abandon' | null>(null);

  const gpsMode = config.useGps && hasGeo && !gpsFailed;
  const gpsUnavailable = config.useGps && (!hasGeo || gpsFailed);
  const gpsModeRef = useRef(gpsMode);
  gpsModeRef.current = gpsMode;
  const soundRef = useRef(config.sound);
  soundRef.current = config.sound;

  const commit = useCallback(() => {
    setView({
      clock: clockRef.current,
      marks: marksRef.current.slice(),
      distanceM: distanceRef.current,
      samples: samplesRef.current.slice(),
    });
    setNow(Date.now());
  }, []);

  const saveDraft = useCallback(() => {
    if (endedRef.current || !startedRef.current) return;
    try {
      saveRunDraft({
        clock: clockRef.current,
        targetKm: config.targetDistanceKm,
        targetSec: config.targetDurationSec,
        gps: config.useGps,
        sound: config.sound,
        distanceM: distanceRef.current,
        marks: marksRef.current.slice(),
        lastPoint: gpsStateRef.current.last,
        samples: samplesRef.current.slice(),
        savedAt: Date.now(),
      } satisfies RunDraft);
    } catch {
      // stockage indisponible : on continue sans brouillon
    }
  }, [config.targetDistanceKm, config.targetDurationSec, config.useGps, config.sound]);

  const notifyKm = useCallback(() => {
    if (!soundRef.current) return;
    try {
      audioSynth.playSetDoneSound();
    } catch {
      // son indisponible
    }
    try {
      navigator.vibrate?.(200);
    } catch {
      // vibration indisponible
    }
  }, []);

  const pushSample = useCallback((tSec: number, dM: number) => {
    const next = [...samplesRef.current, { t: tSec, d: dM }];
    samplesRef.current = next.slice(-MAX_SAMPLES);
  }, []);

  /** Applique une nouvelle distance : crée les marks des km franchis (temps interpolé) et notifie */
  const applyDistance = useCallback(
    (newM: number, prevT: number, newT: number) => {
      const prevM = distanceRef.current;
      const crossings = kmCrossings(prevM, newM, prevT, newT);
      distanceRef.current = newM;
      let added = false;
      for (const c of crossings) {
        if (c.km > marksRef.current.length) {
          marksRef.current = [...marksRef.current, c.t];
          added = true;
        }
      }
      pushSample(newT, newM);
      if (added) notifyKm();
      return added;
    },
    [notifyKm, pushSample],
  );

  // Décompte 3-2-1 puis démarrage de l'horloge
  useEffect(() => {
    if (count === null) return;
    if (config.sound) {
      try {
        audioSynth.playTimerBeep(false);
      } catch {
        // son indisponible
      }
    }
    const id = window.setTimeout(() => {
      if (count > 1) {
        setCount(count - 1);
        return;
      }
      if (config.sound) {
        try {
          audioSynth.playTimerBeep(true);
        } catch {
          // son indisponible
        }
      }
      clockRef.current = clockStart(Date.now());
      startedRef.current = true;
      setCount(null);
      commit();
      saveDraft();
    }, 1000);
    return () => window.clearTimeout(id);
  }, [count, config.sound, commit, saveDraft]);

  // Rafraîchissement de l'affichage (le temps réel vient des horodatages)
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  // GPS
  useEffect(() => {
    if (!config.useGps || !hasGeo) return;
    let watchId: number | null = null;
    try {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          gpsFixSeenRef.current = true;
          if (endedRef.current || !startedRef.current) return;
          const clock = clockRef.current;
          if (!clockIsRunning(clock)) return; // en pause : rien n'est accumulé
          const nowMs = Date.now();
          const point: GpsPoint = {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            t: pos.timestamp || nowMs,
          };
          const prevState = gpsStateRef.current;
          const nextState = accumulateGps({ ...prevState, distanceM: distanceRef.current }, point);
          if (nextState === prevState || nextState.distanceM === distanceRef.current) {
            gpsStateRef.current = { ...nextState, distanceM: distanceRef.current };
            return;
          }
          const elapsedSec = clockElapsedMs(clock, nowMs) / 1000;
          gpsStateRef.current = nextState;
          applyDistance(nextState.distanceM, lastGpsElapsedRef.current, elapsedSec);
          lastGpsElapsedRef.current = elapsedSec;
          commit();
          saveDraft();
        },
        (err) => {
          // Perte de signal passagère (tunnel, immeubles) après un premier fix : on garde le GPS, la surveillance continue.
          if (err.code !== err.PERMISSION_DENIED && gpsFixSeenRef.current) return;
          // Permission refusée, ou aucun signal depuis le départ : bascule en mode manuel sans bloquer
          gpsFailedRef.current = true;
          setGpsFailed(true);
          if (watchId !== null) {
            navigator.geolocation.clearWatch(watchId);
            watchId = null;
          }
        },
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
      );
    } catch {
      gpsFailedRef.current = true;
      setGpsFailed(true);
    }
    return () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, [config.useGps, hasGeo, applyDistance, commit, saveDraft]);

  // Écran allumé
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let released = false;
    const acquire = async () => {
      try {
        const l = await navigator.wakeLock?.request('screen');
        if (!l) return;
        if (released) {
          void l.release().catch(() => undefined);
          return;
        }
        lock = l;
      } catch {
        // refusé : sans effet
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !released) {
        if (lock) void lock.release().catch(() => undefined);
        lock = null;
        void acquire();
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      released = true;
      document.removeEventListener('visibilitychange', onVisible);
      if (lock) void lock.release().catch(() => undefined);
      lock = null;
    };
  }, []);

  // Brouillon : toutes les 5 s et à la fermeture de la page
  useEffect(() => {
    const id = window.setInterval(saveDraft, DRAFT_SAVE_MS);
    const onHide = () => saveDraft();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pagehide', onHide);
    };
  }, [saveDraft]);

  // ---------- Actions ----------

  const togglePause = () => {
    if (!startedRef.current) return;
    const t = Date.now();
    if (clockIsRunning(clockRef.current)) {
      clockRef.current = clockPause(clockRef.current, t);
      // la référence GPS est oubliée : la distance parcourue pendant la pause ne compte pas
      gpsStateRef.current = { distanceM: distanceRef.current, last: null };
    } else {
      clockRef.current = clockResume(clockRef.current, t);
      lastGpsElapsedRef.current = clockElapsedMs(clockRef.current, t) / 1000;
      setResumeNotice(false);
    }
    commit();
    saveDraft();
  };

  /**
   * Bouton KM.
   * - Sans GPS : ajoute exactement 1 km et enregistre un mark au temps courant.
   * - Avec GPS : CORRECTION. On recale la distance sur le km entier le plus proche de la distance GPS
   *   (écart toujours < 0,5 km par construction) et, si le mark de ce km manque, on l'enregistre au temps
   *   courant. Si le GPS a déjà enregistré ce km (nearest <= marks), on ne touche à rien pour ne pas
   *   reculer la distance ni fausser les temps déjà interpolés.
   */
  const pressKm = () => {
    const tNow = Date.now();
    if (!startedRef.current || tNow - lastKmTapRef.current < KM_TAP_GUARD_MS) return;
    lastKmTapRef.current = tNow;
    const clock = clockRef.current;
    const elapsedSec = clockElapsedMs(clock, tNow) / 1000;
    if (gpsModeRef.current) {
      const nearest = Math.round(distanceRef.current / 1000);
      if (nearest < 1 || nearest <= marksRef.current.length) return;
      if (Math.abs(nearest * 1000 - distanceRef.current) >= 500) return;
      applyDistance(nearest * 1000, elapsedSec, elapsedSec);
      gpsStateRef.current = { ...gpsStateRef.current, distanceM: distanceRef.current };
    } else {
      applyDistance(distanceRef.current + 1000, elapsedSec, elapsedSec);
    }
    lastGpsElapsedRef.current = elapsedSec;
    commit();
    saveDraft();
  };

  const finish = () => {
    const t = Date.now();
    const elapsedSec = clockElapsedMs(clockRef.current, t) / 1000;
    const result: RunResult = {
      durationSec: Math.round(elapsedSec),
      distanceKm: distanceRef.current / 1000,
      splitsSec: splitsFromMarks(marksRef.current),
      gps: config.useGps && hasGeo && !gpsFailedRef.current,
    };
    endedRef.current = true;
    clearRunDraft();
    onEnd(result);
  };

  const abandon = () => {
    endedRef.current = true;
    clearRunDraft();
    onAbandon();
  };

  // ---------- Valeurs affichées ----------

  const started = count === null;
  const running = started && clockIsRunning(view.clock);
  const paused = started && !running;
  const elapsedSec = clockElapsedMs(view.clock, now) / 1000;
  const distKm = view.distanceM / 1000;
  const lastMark = view.marks.length ? view.marks[view.marks.length - 1] : 0;
  const kmTimeSec = Math.max(0, elapsedSec - lastMark);
  const avg = averagePace(elapsedSec, distKm);
  const cur = windowPace(view.samples);
  const targetKm = config.targetDistanceKm;
  const targetSec = config.targetDurationSec;
  const targetPace = requiredPace(targetKm, targetSec) ?? 0;
  const progress = targetKm > 0 ? Math.min(1, distKm / targetKm) : 0;
  const reached = targetKm > 0 && distKm >= targetKm;
  const remKm = Math.max(0, targetKm - distKm);
  const remPace = remainingPace(targetKm, targetSec, distKm, elapsedSec);
  const remSec = Math.max(0, targetSec - elapsedSec);
  const delta = distKm >= 0.05 && targetPace > 0 ? aheadBehindSec(elapsedSec, distKm, targetPace) : null;
  const projected = projectedFinishSec(elapsedSec, distKm, targetKm);
  const splits = splitsFromMarks(view.marks);
  const bestIdx = splits.length > 1 ? splits.indexOf(Math.min(...splits)) : -1;

  // ---------- Style ----------

  const bg = isLight ? 'bg-[#faf5ee]' : 'bg-[#0a0a10]';
  const text = isLight ? 'text-[#1c1410]' : 'text-white';
  const sub = isLight ? 'text-[#4a3a30]' : 'text-slate-300';
  const card = isLight ? 'bg-white border-[#e3d3c0]' : 'bg-white/[0.07] border-white/15';
  const gradient = isLight
    ? 'linear-gradient(135deg, #c05a3e 0%, #d97706 100%)'
    : 'linear-gradient(135deg, #7C3AED 0%, #EC4899 100%)';
  const ghostBtn = isLight
    ? 'bg-white border-[#d8c5ae] text-[#1c1410] active:bg-[#f1e6d8]'
    : 'bg-white/10 border-white/25 text-white active:bg-white/20';

  // Décompte plein écran
  if (count !== null) {
    return (
      <div
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center ${bg} ${text}`}
        role="status"
        aria-live="assertive"
      >
        <p className={`text-lg font-semibold mb-4 ${sub}`}>Prépare-toi…</p>
        <div
          key={count}
          className="text-[10rem] leading-none font-black tabular-nums"
          style={{ background: gradient, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}
        >
          {count}
        </div>
        <button
          type="button"
          onClick={abandon}
          className={`mt-12 min-h-[44px] px-5 rounded-xl border text-sm font-semibold ${ghostBtn}`}
        >
          Annuler
        </button>
      </div>
    );
  }

  return (
    <div className={`fixed inset-0 z-50 flex flex-col ${bg} ${text} overflow-y-auto`}>
      <div className="flex-1 flex flex-col gap-3 px-4 pt-4 pb-3 max-w-md w-full mx-auto">
        {/* Messages discrets */}
        {resumeNotice && (
          <div className={`rounded-xl border px-3 py-2 text-sm font-semibold ${card}`} role="status">
            Course reprise — appuie sur Reprendre
          </div>
        )}
        {gpsUnavailable && (
          <div className={`flex items-center gap-2 text-sm font-medium ${sub}`} role="status">
            <MapPinOff size={16} aria-hidden="true" />
            GPS indisponible — utilise le bouton KM
          </div>
        )}

        {/* Chrono */}
        <div className="text-center pt-2">
          <div
            className="font-black tabular-nums leading-none text-[5.25rem] sm:text-[6rem]"
            aria-label={`Temps écoulé ${formatClock(elapsedSec)}`}
          >
            {formatClock(elapsedSec)}
          </div>
          {paused && <div className="mt-1 text-sm font-bold tracking-widest uppercase text-amber-500">En pause</div>}
        </div>

        {/* Distance + chrono du km */}
        <div className="grid grid-cols-2 gap-3">
          <div className={`rounded-2xl border p-3 ${card}`}>
            <div className={`text-xs font-semibold uppercase tracking-wide ${sub}`}>Distance</div>
            <div className="text-3xl font-black tabular-nums">
              {formatKm(distKm)} <span className={`text-base font-semibold ${sub}`}>km</span>
            </div>
          </div>
          <div className={`rounded-2xl border p-3 ${card}`}>
            <div className={`text-xs font-semibold uppercase tracking-wide ${sub}`}>Km en cours</div>
            <div className="text-3xl font-black tabular-nums">{formatClock(kmTimeSec)}</div>
          </div>
          <div className={`rounded-2xl border p-3 ${card}`}>
            <div className={`text-xs font-semibold uppercase tracking-wide ${sub}`}>Allure moyenne</div>
            <div className="text-2xl font-black tabular-nums">
              {avg === null ? '—' : formatPace(avg)} <span className={`text-sm font-semibold ${sub}`}>/km</span>
            </div>
          </div>
          <div className={`rounded-2xl border p-3 ${card}`}>
            <div className={`text-xs font-semibold uppercase tracking-wide ${sub}`}>Allure actuelle</div>
            <div className="text-2xl font-black tabular-nums">
              {cur === null ? '—' : formatPace(cur)} <span className={`text-sm font-semibold ${sub}`}>/km</span>
            </div>
          </div>
        </div>

        {/* Progression vers l'objectif */}
        <div className={`rounded-2xl border p-3 ${card}`}>
          <div
            className={`h-3 rounded-full overflow-hidden ${isLight ? 'bg-[#eadcc9]' : 'bg-white/15'}`}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            aria-label="Progression vers l'objectif"
          >
            <div className="h-full rounded-full" style={{ width: `${progress * 100}%`, background: gradient }} />
          </div>
          <div className="mt-2 text-base font-bold">
            {reached ? (
              'Objectif atteint !'
            ) : (
              <>
                Reste {formatKm(remKm)} km en {formatClock(remSec)}
                {remPace !== null && <> → allure nécessaire {formatPace(remPace)}/km</>}
              </>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {delta !== null && (
              <span
                className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-black tabular-nums ${
                  delta >= 0 ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                }`}
              >
                {delta >= 0 ? `+${formatClock(delta)} d'avance` : `−${formatClock(-delta)} de retard`}
              </span>
            )}
            {projected !== null && (
              <span className={`text-sm font-semibold ${sub}`}>
                Arrivée prévue {formatClock(projected)} (objectif {formatClock(targetSec)})
              </span>
            )}
          </div>
        </div>

        {/* Temps par km */}
        {splits.length > 0 && (
          <div>
            <div className={`text-xs font-semibold uppercase tracking-wide mb-1 ${sub}`}>Temps par km</div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {splits.map((s, i) => (
                <div
                  key={i}
                  className={`shrink-0 rounded-xl border px-3 py-2 text-center ${
                    i === bestIdx ? 'text-white border-transparent' : card
                  }`}
                  style={i === bestIdx ? { background: gradient } : undefined}
                >
                  <div className={`text-[11px] font-semibold ${i === bestIdx ? 'text-white/90' : sub}`}>
                    km {i + 1}
                    {i === bestIdx ? ' · meilleur' : ''}
                  </div>
                  <div className="text-lg font-black tabular-nums">{formatClock(s)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Commandes */}
      <div className={`px-4 pb-5 pt-3 max-w-md w-full mx-auto`}>
        {confirm === 'end' ? (
          <div className={`rounded-2xl border p-3 ${card}`} role="alertdialog" aria-label="Terminer la course ?">
            <div className="text-base font-bold mb-3 text-center">Terminer la course ?</div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirm(null)}
                className={`min-h-[52px] rounded-xl border font-bold flex items-center justify-center gap-2 ${ghostBtn}`}
              >
                <X size={18} aria-hidden="true" /> Non
              </button>
              <button
                type="button"
                onClick={finish}
                className="min-h-[52px] rounded-xl font-bold text-white flex items-center justify-center gap-2"
                style={{ background: gradient }}
              >
                <Check size={18} aria-hidden="true" /> Oui
              </button>
            </div>
          </div>
        ) : confirm === 'abandon' ? (
          <div className={`rounded-2xl border p-3 ${card}`} role="alertdialog" aria-label="Abandonner la course ?">
            <div className="text-base font-bold mb-3 text-center">Abandonner la course ? Rien ne sera enregistré.</div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirm(null)}
                className={`min-h-[52px] rounded-xl border font-bold flex items-center justify-center gap-2 ${ghostBtn}`}
              >
                <X size={18} aria-hidden="true" /> Non
              </button>
              <button
                type="button"
                onClick={abandon}
                className="min-h-[52px] rounded-xl font-bold text-white bg-red-600 active:bg-red-700 flex items-center justify-center gap-2"
              >
                <Check size={18} aria-hidden="true" /> Oui
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-[1fr_auto_auto] gap-3 items-stretch">
              <button
                type="button"
                onClick={togglePause}
                className="min-h-[64px] rounded-2xl text-white text-xl font-black flex items-center justify-center gap-2"
                style={{ background: gradient }}
                aria-label={running ? 'Mettre en pause' : 'Reprendre la course'}
              >
                {running ? <Pause size={26} aria-hidden="true" /> : <Play size={26} aria-hidden="true" />}
                {running ? 'Pause' : 'Reprendre'}
              </button>
              <button
                type="button"
                onClick={pressKm}
                className={`min-h-[64px] min-w-[72px] px-4 rounded-2xl border-2 text-lg font-black flex items-center justify-center gap-1.5 ${ghostBtn}`}
                aria-label={gpsMode ? 'Corriger au kilomètre' : 'Ajouter un kilomètre'}
              >
                <Flag size={20} aria-hidden="true" /> KM
              </button>
              <button
                type="button"
                onClick={() => setConfirm('end')}
                className="min-h-[64px] min-w-[64px] px-4 rounded-2xl bg-red-600 active:bg-red-700 text-white font-black flex items-center justify-center gap-1.5"
                aria-label="Terminer la course"
              >
                <Square size={18} aria-hidden="true" />
                <span className="hidden min-[380px]:inline">Terminer</span>
              </button>
            </div>
            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => setConfirm('abandon')}
                className={`min-h-[44px] px-4 text-sm font-semibold underline underline-offset-2 ${sub}`}
              >
                Abandonner
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

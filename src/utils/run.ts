// Logique pure du mode course : formats, calculs de cible, GPS, chronomètre.
// Aucune dépendance au DOM ni à React : tout est testable (run.test.ts).

// ---------- Formats et saisies ----------

const MAX_PACE_SEC = 3600; // 60 min/km : au-delà, ce n'est plus une allure plausible
const MAX_DURATION_SEC = 24 * 3600;

const pad2 = (n: number) => String(n).padStart(2, '0');

const isPositive = (n: number) => Number.isFinite(n) && n > 0;

/** Allure en secondes/km → « 5:30 » ; « --:-- » si invalide */
export const formatPace = (secPerKm: number): string => {
  if (!isPositive(secPerKm)) return '--:--';
  const total = Math.round(secPerKm);
  return `${Math.floor(total / 60)}:${pad2(total % 60)}`;
};

/** Durée en secondes → « 28:05 » ou « 1:02:03 » (arrondie à la seconde inférieure) */
export const formatClock = (sec: number): string => {
  const total = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
};

/** Écart signé en secondes → « +0:25 » / « -0:12 » */
export const formatDelta = (sec: number): string => {
  const r = Math.round(sec);
  return `${r < 0 ? '-' : '+'}${formatClock(Math.abs(r))}`;
};

/** Distance en km avec virgule française : 5.2 → « 5,20 » */
export const formatKm = (km: number, decimals = 2): string =>
  (Number.isFinite(km) ? km : 0).toFixed(decimals).replace('.', ',');

/** « 5:30 » → 330 ; « 5 » → 300 (minutes) ; null si invalide */
export const parsePace = (text: string): number | null => {
  const t = String(text).trim().replace(',', '.');
  if (!t) return null;
  let sec: number;
  if (t.includes(':')) {
    const m = /^(\d{1,2}):(\d{1,2})$/.exec(t);
    if (!m || Number(m[2]) > 59) return null;
    sec = Number(m[1]) * 60 + Number(m[2]);
  } else {
    if (!/^\d+(\.\d+)?$/.test(t)) return null;
    sec = Number(t) * 60;
  }
  return isPositive(sec) && sec <= MAX_PACE_SEC ? Math.round(sec) : null;
};

/** « 28:05 », « 1:02:03 » ou « 28 » (minutes) → secondes ; null si invalide */
export const parseDuration = (text: string): number | null => {
  const t = String(text).trim().replace(',', '.');
  if (!t) return null;
  let sec: number;
  if (t.includes(':')) {
    const parts = t.split(':');
    if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d{1,3}$/.test(p))) return null;
    const nums = parts.map(Number);
    if (nums.slice(1).some((n) => n > 59)) return null;
    sec = parts.length === 3 ? nums[0] * 3600 + nums[1] * 60 + nums[2] : nums[0] * 60 + nums[1];
  } else {
    if (!/^\d+(\.\d+)?$/.test(t)) return null;
    sec = Number(t) * 60;
  }
  return isPositive(sec) && sec <= MAX_DURATION_SEC ? Math.round(sec) : null;
};

/** Distance saisie (virgule ou point) en km ; null si invalide */
export const parseKm = (text: string): number | null => {
  const t = String(text).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return isPositive(n) && n <= 300 ? n : null;
};

/** Vitesse en km/h pour une allure en secondes/km */
export const speedKmh = (secPerKm: number): number => (isPositive(secPerKm) ? 3600 / secPerKm : 0);

// ---------- Calculs de cible ----------

/** Allure (s/km) nécessaire pour parcourir distanceKm en durationSec */
export const requiredPace = (distanceKm: number, durationSec: number): number | null =>
  isPositive(distanceKm) && isPositive(durationSec) ? durationSec / distanceKm : null;

/** Temps théorique (s) pour atteindre distanceKm à l'allure cible */
export const scheduleSec = (distanceKm: number, targetPaceSecPerKm: number): number => distanceKm * targetPaceSecPerKm;

/** Avance sur le planning en secondes : positif = en avance, négatif = en retard */
export const aheadBehindSec = (elapsedSec: number, distanceKm: number, targetPaceSecPerKm: number): number =>
  scheduleSec(distanceKm, targetPaceSecPerKm) - elapsedSec;

/** Allure (s/km) nécessaire sur le reste ; null si la distance est déjà atteinte ou le temps écoulé */
export const remainingPace = (targetKm: number, targetSec: number, distanceKm: number, elapsedSec: number): number | null => {
  const remainingKm = targetKm - distanceKm;
  const remainingSec = targetSec - elapsedSec;
  return remainingKm > 0 && remainingSec > 0 ? remainingSec / remainingKm : null;
};

/** Temps d'arrivée (s) à l'allure moyenne actuelle ; null tant que la distance est < 0,05 km */
export const projectedFinishSec = (elapsedSec: number, distanceKm: number, targetKm: number): number | null =>
  distanceKm < 0.05 || !isPositive(elapsedSec) ? null : (elapsedSec / distanceKm) * targetKm;

/** Distance (km) parcourue en durationSec à une allure donnée */
export const distanceInTime = (durationSec: number, paceSecPerKm: number): number =>
  isPositive(paceSecPerKm) && durationSec > 0 ? durationSec / paceSecPerKm : 0;

/** Allure moyenne (s/km) ; null si la distance est trop faible */
export const averagePace = (elapsedSec: number, distanceKm: number): number | null =>
  distanceKm >= 0.05 && elapsedSec > 0 ? elapsedSec / distanceKm : null;

/** Kilocalories estimées : poids (kg) × distance (km) × 1,0 */
export const estimateRunKcal = (weightKg: number, distanceKm: number): number => {
  const w = Number.isFinite(weightKg) && weightKg > 0 ? weightKg : 70;
  return Math.max(0, Math.round(w * (Number.isFinite(distanceKm) ? distanceKm : 0) * 1.0));
};

// ---------- GPS ----------

export interface GpsPoint {
  lat: number;
  lon: number;
  /** Précision horizontale en mètres */
  accuracy: number;
  /** Horodatage en ms */
  t: number;
}

export interface GpsState {
  distanceM: number;
  last: GpsPoint | null;
}

export const GPS_MAX_ACCURACY_M = 30;
export const GPS_MIN_MOVE_M = 3;
export const GPS_MAX_SPEED_MS = 10;

export const emptyGpsState = (): GpsState => ({ distanceM: 0, last: null });

/** Distance en mètres entre deux coordonnées (formule de haversine) */
export const haversineMeters = (a: { lat: number; lon: number }, b: { lat: number; lon: number }): number => {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

/**
 * Nouvel état GPS après un point. Ignorés (état inchangé) : précision > 30 m, déplacement < 3 m (bruit à l'arrêt),
 * vitesse > 10 m/s (saut de position). Le point de référence ne change que si le point est accepté.
 */
export const accumulateGps = (state: GpsState, point: GpsPoint): GpsState => {
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return state;
  if (point.accuracy > GPS_MAX_ACCURACY_M) return state;
  if (!state.last) return { distanceM: state.distanceM, last: point };
  const d = haversineMeters(state.last, point);
  if (d < GPS_MIN_MOVE_M) return state;
  const dtSec = (point.t - state.last.t) / 1000;
  if (dtSec <= 0 || d / dtSec > GPS_MAX_SPEED_MS) return state;
  return { distanceM: state.distanceM + d, last: point };
};

/**
 * Passages de kilomètres entre deux distances (m) : pour chaque borne franchie, le temps écoulé interpolé
 * linéairement entre les deux mesures (évite de fausser les temps par km).
 */
export const kmCrossings = (prevM: number, newM: number, prevT: number, newT: number): { km: number; t: number }[] => {
  const out: { km: number; t: number }[] = [];
  if (!(newM > prevM)) return out;
  for (let km = Math.floor(prevM / 1000) + 1; km * 1000 <= newM && out.length < 300; km++) {
    out.push({ km, t: prevT + ((km * 1000 - prevM) / (newM - prevM)) * (newT - prevT) });
  }
  return out;
};

/** Durées de chaque kilomètre à partir des temps de passage cumulés (marks[i] = temps écoulé au km i+1) */
export const splitsFromMarks = (marks: number[]): number[] => marks.map((t, i) => t - (i === 0 ? 0 : marks[i - 1]));

export interface PaceSample {
  /** Temps écoulé (s) */
  t: number;
  /** Distance (m) */
  d: number;
}

/**
 * Allure actuelle (s/km) sur une fenêtre glissante d'environ windowM mètres ; null si la fenêtre est
 * trop courte (< 50 m) ou le temps nul.
 */
export const windowPace = (samples: PaceSample[], windowM = 200): number | null => {
  if (samples.length < 2) return null;
  const last = samples[samples.length - 1];
  let ref = samples[0];
  for (let i = samples.length - 2; i >= 0; i--) {
    ref = samples[i];
    if (last.d - samples[i].d >= windowM) break;
  }
  const dm = last.d - ref.d;
  const dt = last.t - ref.t;
  return dm >= 50 && dt > 0 ? (dt / dm) * 1000 : null;
};

// ---------- Chronomètre basé sur des horodatages ----------
// Le temps écoulé se déduit de Date.now() et des pauses cumulées, jamais d'un compteur d'intervalle
// (les téléphones ralentissent les timers en arrière-plan).

export interface RunClock {
  /** Temps cumulé (ms) des périodes de course déjà terminées */
  accumMs: number;
  /** Début de la période en cours (ms) ; null = en pause / pas démarré */
  runningSince: number | null;
}

export const newClock = (): RunClock => ({ accumMs: 0, runningSince: null });

export const clockStart = (now: number): RunClock => ({ accumMs: 0, runningSince: now });

export const clockElapsedMs = (clock: RunClock, now: number): number =>
  clock.accumMs + (clock.runningSince === null ? 0 : Math.max(0, now - clock.runningSince));

export const clockPause = (clock: RunClock, now: number): RunClock =>
  clock.runningSince === null ? clock : { accumMs: clockElapsedMs(clock, now), runningSince: null };

export const clockResume = (clock: RunClock, now: number): RunClock =>
  clock.runningSince === null ? { accumMs: clock.accumMs, runningSince: now } : clock;

export const clockIsRunning = (clock: RunClock): boolean => clock.runningSince !== null;

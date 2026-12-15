import { describe, expect, it } from 'vitest';
import {
  accumulateGps,
  aheadBehindSec,
  averagePace,
  clockElapsedMs,
  clockPause,
  clockResume,
  clockStart,
  distanceInTime,
  emptyGpsState,
  estimateRunKcal,
  formatClock,
  formatDelta,
  formatKm,
  formatPace,
  haversineMeters,
  kmCrossings,
  parseDuration,
  parseKm,
  parsePace,
  projectedFinishSec,
  remainingPace,
  requiredPace,
  scheduleSec,
  speedKmh,
  splitsFromMarks,
  windowPace,
} from './run';

describe('formats', () => {
  it('formatPace', () => {
    expect(formatPace(330)).toBe('5:30');
    expect(formatPace(359.6)).toBe('6:00');
    expect(formatPace(0)).toBe('--:--');
    expect(formatPace(NaN)).toBe('--:--');
  });
  it('formatClock', () => {
    expect(formatClock(1685)).toBe('28:05');
    expect(formatClock(3723)).toBe('1:02:03');
    expect(formatClock(5)).toBe('0:05');
    expect(formatClock(-3)).toBe('0:00');
  });
  it('formatDelta et formatKm', () => {
    expect(formatDelta(25)).toBe('+0:25');
    expect(formatDelta(-12)).toBe('-0:12');
    expect(formatKm(5.2)).toBe('5,20');
    expect(formatKm(0)).toBe('0,00');
  });
  it('parsePace', () => {
    expect(parsePace('5:30')).toBe(330);
    expect(parsePace('6')).toBe(360);
    expect(parsePace('5:75')).toBeNull();
    expect(parsePace('abc')).toBeNull();
    expect(parsePace('')).toBeNull();
    expect(parsePace('0:00')).toBeNull();
  });
  it('parseDuration', () => {
    expect(parseDuration('28:05')).toBe(1685);
    expect(parseDuration('28')).toBe(1680);
    expect(parseDuration('1:02:03')).toBe(3723);
    expect(parseDuration('90:00')).toBe(5400);
    expect(parseDuration('10:99')).toBeNull();
    expect(parseDuration('1:2:3:4')).toBeNull();
    expect(parseDuration('x')).toBeNull();
    expect(parseDuration('-5')).toBeNull();
  });
  it('parseKm', () => {
    expect(parseKm('5,2')).toBe(5.2);
    expect(parseKm('10')).toBe(10);
    expect(parseKm('0')).toBeNull();
    expect(parseKm('a')).toBeNull();
  });
  it('speedKmh', () => {
    expect(speedKmh(360)).toBe(10);
    expect(speedKmh(0)).toBe(0);
  });
});

describe('cible', () => {
  it('requiredPace', () => {
    expect(requiredPace(5, 1800)).toBe(360);
    expect(requiredPace(0, 1800)).toBeNull();
  });
  it('scheduleSec et aheadBehindSec (positif = en avance)', () => {
    expect(scheduleSec(2, 360)).toBe(720);
    expect(aheadBehindSec(700, 2, 360)).toBe(20);
    expect(aheadBehindSec(750, 2, 360)).toBe(-30);
  });
  it('remainingPace', () => {
    expect(remainingPace(5, 1800, 2, 600)).toBe(400);
    expect(remainingPace(5, 1800, 5, 600)).toBeNull();
    expect(remainingPace(5, 1800, 2, 1800)).toBeNull();
  });
  it('projectedFinishSec', () => {
    expect(projectedFinishSec(600, 2, 5)).toBe(1500);
    expect(projectedFinishSec(10, 0.04, 5)).toBeNull();
  });
  it('distanceInTime, averagePace', () => {
    expect(distanceInTime(1800, 360)).toBe(5);
    expect(distanceInTime(1800, 0)).toBe(0);
    expect(averagePace(600, 2)).toBe(300);
    expect(averagePace(600, 0.01)).toBeNull();
  });
  it('estimateRunKcal', () => {
    expect(estimateRunKcal(70, 5.2)).toBe(364);
    expect(estimateRunKcal(0, 10)).toBe(700);
  });
});

describe('GPS', () => {
  // 0,001 degré de latitude ~ 111,2 m
  const pt = (lat: number, t: number, accuracy = 5) => ({ lat, lon: 2, accuracy, t });

  it('haversine : ~111 m pour 0,001 degré de latitude', () => {
    expect(haversineMeters({ lat: 48, lon: 2 }, { lat: 48.001, lon: 2 })).toBeCloseTo(111.2, 0);
  });

  it('accumule les déplacements valides', () => {
    let s = emptyGpsState();
    s = accumulateGps(s, pt(48, 0));
    expect(s.distanceM).toBe(0);
    s = accumulateGps(s, pt(48.0001, 5000)); // ~11 m en 5 s
    s = accumulateGps(s, pt(48.0002, 10000));
    expect(s.distanceM).toBeCloseTo(22.2, 0);
  });

  it('ignore une mauvaise précision', () => {
    let s = accumulateGps(emptyGpsState(), pt(48, 0));
    s = accumulateGps(s, pt(48.0001, 5000, 50));
    expect(s.distanceM).toBe(0);
    expect(s.last?.t).toBe(0);
  });

  it('ignore le bruit < 3 m mais le cumule ensuite', () => {
    let s = accumulateGps(emptyGpsState(), pt(48, 0));
    s = accumulateGps(s, pt(48.00001, 1000)); // ~1,1 m
    expect(s.distanceM).toBe(0);
    s = accumulateGps(s, pt(48.00004, 2000)); // ~4,4 m depuis le point de référence
    expect(s.distanceM).toBeGreaterThan(3);
  });

  it('ignore les sauts > 10 m/s', () => {
    let s = accumulateGps(emptyGpsState(), pt(48, 0));
    s = accumulateGps(s, pt(48.01, 1000)); // 1,1 km en 1 s
    expect(s.distanceM).toBe(0);
    expect(s.last?.t).toBe(0);
  });

  it('ignore un horodatage non croissant', () => {
    let s = accumulateGps(emptyGpsState(), pt(48, 5000));
    s = accumulateGps(s, pt(48.0003, 5000));
    expect(s.distanceM).toBe(0);
  });

  it('détecte les passages de km avec interpolation', () => {
    // de 900 m à 1100 m entre t=100 et t=140 : la borne 1000 m est à t=120
    expect(kmCrossings(900, 1100, 100, 140)).toEqual([{ km: 1, t: 120 }]);
    expect(kmCrossings(0, 500, 0, 100)).toEqual([]);
    expect(kmCrossings(900, 3100, 0, 220).map((c) => c.km)).toEqual([1, 2, 3]);
    expect(kmCrossings(900, 1000, 0, 10)).toEqual([{ km: 1, t: 10 }]);
  });

  it('splitsFromMarks', () => {
    expect(splitsFromMarks([300, 610, 905])).toEqual([300, 310, 295]);
    expect(splitsFromMarks([])).toEqual([]);
  });

  it('windowPace sur ~200 m', () => {
    const samples = [
      { t: 0, d: 0 },
      { t: 60, d: 200 }, // 300 s/km
      { t: 120, d: 400 },
    ];
    expect(windowPace(samples, 200)).toBeCloseTo(300, 5);
    expect(windowPace([{ t: 0, d: 0 }], 200)).toBeNull();
    expect(windowPace([{ t: 0, d: 0 }, { t: 10, d: 20 }], 200)).toBeNull();
  });
});

describe('chronomètre à horodatages', () => {
  it('compte le temps réel, pas les ticks', () => {
    const c = clockStart(1000);
    expect(clockElapsedMs(c, 61000)).toBe(60000);
  });
  it('la pause fige le temps puis la reprise le relance', () => {
    let c = clockStart(0);
    c = clockPause(c, 30000);
    expect(clockElapsedMs(c, 90000)).toBe(30000);
    c = clockResume(c, 100000);
    expect(clockElapsedMs(c, 110000)).toBe(40000);
  });
  it('pause et reprise répétées sont idempotentes', () => {
    let c = clockStart(0);
    c = clockPause(clockPause(c, 10000), 20000);
    expect(c.accumMs).toBe(10000);
    c = clockResume(clockResume(c, 30000), 40000);
    expect(clockElapsedMs(c, 50000)).toBe(30000);
  });
});

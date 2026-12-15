import React, { useId, useState } from 'react';
import { ArrowLeft, Gauge, MapPin, Play, Volume2 } from 'lucide-react';
import type { RunConfig, RunScreenProps } from './types';
import {
  distanceInTime,
  formatClock,
  formatKm,
  formatPace,
  parseDuration,
  parseKm,
  parsePace,
  requiredPace,
  speedKmh,
} from '../../utils/run';
import { loadSoundEnabled } from '../../utils/preferences';

interface RunSetupProps extends RunScreenProps {
  initial?: { distanceKm: number; durationSec: number };
  gpsAvailable: boolean;
  onStart: (config: RunConfig) => void;
  onCancel: () => void;
}

const DEFAULT_TARGET = { distanceKm: 5, durationSec: 30 * 60 };

const PRESETS: { label: string; distanceKm: number; durationSec: number }[] = [
  { label: '5 km · 30:00', distanceKm: 5, durationSec: 30 * 60 },
  { label: '10 km · 60:00', distanceKm: 10, durationSec: 60 * 60 },
  { label: 'Semi · 2:00:00', distanceKm: 21.0975, durationSec: 2 * 3600 },
];

/** Distance en texte d'édition : 5 → « 5 », 21.0975 → « 21,0975 » */
const kmToText = (km: number): string => String(Math.round(km * 10000) / 10000).replace('.', ',');

const paceToText = (pace: number | null): string => (pace === null ? '' : formatPace(pace));

export const RunSetup: React.FC<RunSetupProps> = ({ theme, initial, gpsAvailable, onStart, onCancel }) => {
  const isLight = theme === 'warm-light';
  const uid = useId();
  const start = initial ?? DEFAULT_TARGET;

  const [distText, setDistText] = useState(() => kmToText(start.distanceKm));
  const [durText, setDurText] = useState(() => formatClock(start.durationSec));
  const [paceText, setPaceText] = useState(() => paceToText(requiredPace(start.distanceKm, start.durationSec)));
  const [useGps, setUseGps] = useState(gpsAvailable);
  const [sound, setSound] = useState(() => loadSoundEnabled());

  const distanceKm = parseKm(distText);
  const durationSec = parseDuration(durText);
  const paceSec = parsePace(paceText);
  const canStart = distanceKm !== null && durationSec !== null;
  const gpsOn = gpsAvailable && useGps;

  const handleDist = (text: string) => {
    setDistText(text);
    const d = parseKm(text);
    if (d !== null && durationSec !== null) setPaceText(paceToText(requiredPace(d, durationSec)));
  };

  const handleDur = (text: string) => {
    setDurText(text);
    const t = parseDuration(text);
    if (t !== null && distanceKm !== null) setPaceText(paceToText(requiredPace(distanceKm, t)));
  };

  const handlePace = (text: string) => {
    setPaceText(text);
    const p = parsePace(text);
    if (p !== null && distanceKm !== null) setDurText(formatClock(Math.round(distanceKm * p)));
  };

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setDistText(kmToText(p.distanceKm));
    setDurText(formatClock(p.durationSec));
    setPaceText(paceToText(requiredPace(p.distanceKm, p.durationSec)));
  };

  const handleStart = () => {
    if (distanceKm === null || durationSec === null) return;
    onStart({ targetDistanceKm: distanceKm, targetDurationSec: durationSec, useGps: gpsOn, sound });
  };

  const livePace = paceSec ?? (distanceKm !== null && durationSec !== null ? requiredPace(distanceKm, durationSec) : null);

  // Classes de thème
  const page = isLight ? 'bg-[#faf6ef] text-stone-900' : 'bg-zinc-950 text-white';
  const card = isLight ? 'bg-white border-stone-200' : 'bg-zinc-900 border-zinc-800';
  const muted = isLight ? 'text-stone-500' : 'text-zinc-400';
  const inputBase = isLight
    ? 'bg-stone-50 border-stone-300 text-stone-900 placeholder:text-stone-400 focus:border-orange-500'
    : 'bg-zinc-950 border-zinc-700 text-white placeholder:text-zinc-600 focus:border-orange-500';
  const chip = isLight
    ? 'bg-stone-100 border-stone-300 text-stone-800 hover:bg-stone-200'
    : 'bg-zinc-800 border-zinc-700 text-zinc-100 hover:bg-zinc-700';
  const trackOff = isLight ? 'bg-stone-300' : 'bg-zinc-700';

  const field = (
    id: string,
    label: string,
    unit: string,
    value: string,
    onChange: (v: string) => void,
    inputMode: 'decimal' | 'text',
    placeholder: string,
    invalid: boolean
  ) => (
    <div>
      <label htmlFor={id} className={`block text-xs font-black tracking-widest mb-1.5 ${muted}`}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode={inputMode}
          autoComplete="off"
          spellCheck={false}
          value={value}
          placeholder={placeholder}
          aria-invalid={invalid}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full min-h-[52px] rounded-xl border-2 px-4 pr-16 text-xl font-bold tabular-nums outline-none transition-colors ${inputBase} ${
            invalid ? 'border-red-500 focus:border-red-500' : ''
          }`}
        />
        <span className={`absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold pointer-events-none ${muted}`}>
          {unit}
        </span>
      </div>
    </div>
  );

  const toggle = (
    label: string,
    icon: React.ReactNode,
    checked: boolean,
    onChange: (v: boolean) => void,
    disabled = false,
    description?: string
  ) => (
    <div className={`rounded-2xl border p-4 ${card} ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-orange-500 shrink-0" aria-hidden="true">
            {icon}
          </span>
          <span className="font-black tracking-wide">{label}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={label}
          disabled={disabled}
          onClick={() => onChange(!checked)}
          className={`relative shrink-0 min-h-[44px] min-w-[64px] flex items-center justify-center ${
            disabled ? 'cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <span
            className={`relative block h-8 w-14 rounded-full transition-colors ${checked && !disabled ? 'bg-orange-500' : trackOff}`}
          >
            <span
              className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                checked && !disabled ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </span>
        </button>
      </div>
      {description && <p className={`mt-2 text-sm leading-snug ${muted}`}>{description}</p>}
    </div>
  );

  return (
    <div className={`fixed inset-0 z-50 overflow-y-auto ${page}`} role="dialog" aria-label="Mode course">
      <div className="mx-auto w-full max-w-lg px-4 pb-10 pt-4">
        <header className="flex items-center gap-2 mb-5">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Retour"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border ${chip}`}
          >
            <ArrowLeft size={22} aria-hidden="true" />
          </button>
          <h1 className="text-2xl font-black tracking-widest">MODE COURSE</h1>
        </header>

        <div className="flex flex-wrap gap-2 mb-5" role="group" aria-label="Préréglages">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p)}
              className={`min-h-[44px] px-4 rounded-xl border text-sm font-bold transition-colors ${chip}`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className={`rounded-2xl border p-4 space-y-4 mb-4 ${card}`}>
          {field(`${uid}-dist`, 'DISTANCE CIBLE', 'km', distText, handleDist, 'decimal', '5', distText.trim() !== '' && distanceKm === null)}
          {field(`${uid}-dur`, 'DURÉE CIBLE', 'mm:ss', durText, handleDur, 'text', '30:00', durText.trim() !== '' && durationSec === null)}
          {field(`${uid}-pace`, 'ALLURE CIBLE', 'min/km', paceText, handlePace, 'text', '6:00', paceText.trim() !== '' && paceSec === null)}
        </div>

        <div className={`rounded-2xl border p-4 mb-4 ${card}`} aria-live="polite">
          <div className="flex items-center gap-2 mb-2 text-orange-500">
            <Gauge size={18} aria-hidden="true" />
            <span className="text-xs font-black tracking-widest">EN DIRECT</span>
          </div>
          <div className="flex items-end gap-6">
            <div>
              <div className="text-3xl font-black tabular-nums">
                {livePace !== null ? formatPace(livePace) : '--:--'}
                <span className={`text-base font-bold ml-1 ${muted}`}>/km</span>
              </div>
              <div className={`text-xs font-bold tracking-wide ${muted}`}>Allure nécessaire</div>
            </div>
            <div>
              <div className="text-3xl font-black tabular-nums">
                {livePace !== null ? formatKm(speedKmh(livePace), 1) : '--'}
                <span className={`text-base font-bold ml-1 ${muted}`}>km/h</span>
              </div>
              <div className={`text-xs font-bold tracking-wide ${muted}`}>Vitesse</div>
            </div>
          </div>
          {livePace !== null && durationSec !== null && (
            <p className={`mt-3 text-sm ${muted}`}>
              En {formatClock(durationSec)} à cette allure tu parcours{' '}
              <strong className={isLight ? 'text-stone-900' : 'text-white'}>
                {formatKm(distanceInTime(durationSec, livePace))} km
              </strong>
            </p>
          )}
        </div>

        <div className="space-y-3 mb-6">
          {toggle(
            'GPS',
            <MapPin size={22} />,
            gpsOn,
            setUseGps,
            !gpsAvailable,
            "Le GPS ne marche qu'en HTTPS ou en local, écran allumé. Sans GPS, appuie sur KM à chaque kilomètre ou règle la distance à la fin (tapis)."
          )}
          {toggle('Son et vibration à chaque km', <Volume2 size={22} />, sound, setSound)}
        </div>

        <button
          type="button"
          onClick={handleStart}
          disabled={!canStart}
          className={`w-full min-h-[56px] rounded-2xl flex items-center justify-center gap-2 text-lg font-black tracking-widest transition-colors ${
            canStart
              ? 'bg-orange-500 text-white hover:bg-orange-600 active:bg-orange-700'
              : isLight
                ? 'bg-stone-200 text-stone-400 cursor-not-allowed'
                : 'bg-zinc-800 text-zinc-600 cursor-not-allowed'
          }`}
        >
          <Play size={22} aria-hidden="true" />
          DÉMARRER
        </button>
      </div>
    </div>
  );
};

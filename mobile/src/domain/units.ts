export type DistanceUnit = 'm' | 'ft';

const M_TO_FT = 3.28084;

export function formatDistance(metres: number | null | undefined, unit: DistanceUnit): string {
  if (metres == null || !Number.isFinite(metres)) return '—';
  return unit === 'ft' ? `${(metres * M_TO_FT).toFixed(1)}ft` : `${metres.toFixed(1)}m`;
}

/** For voice callouts: "six point eight metres" style is left to TTS; we give "6.8 metres". */
export function spokenDistance(metres: number, unit: DistanceUnit): string {
  return unit === 'ft' ? `${(metres * M_TO_FT).toFixed(1)} feet` : `${metres.toFixed(1)} metres`;
}

export function pct(made: number, attempts: number): number | null {
  return attempts > 0 ? made / attempts : null;
}

export function formatPct(value: number | null, digits = 0): string {
  if (value == null) return '—';
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

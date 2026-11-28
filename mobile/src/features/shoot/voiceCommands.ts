/** Maps a recognised phrase to a HUD command. Pure so it can be unit tested. */
export type VoiceCommand = 'END' | 'PAUSE' | 'RESUME' | 'MADE' | 'MISSED' | 'UNDO';

export function parseVoiceCommand(transcript: string): VoiceCommand | null {
  const t = transcript.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (/\b(end|finish|stop) (the )?(session|shooting)\b/.test(t) || t === 'end' || t === 'finish') return 'END';
  if (/\b(pause|hold on|time out|timeout)\b/.test(t)) return 'PAUSE';
  if (/\b(resume|continue|go again|unpause)\b/.test(t)) return 'RESUME';
  if (/\b(undo|scratch that|delete last)\b/.test(t)) return 'UNDO';
  if (/\b(miss|missed|brick|no good)\b/.test(t)) return 'MISSED';
  if (/\b(make|made|bucket|swish|cash)\b/.test(t)) return 'MADE';
  return null;
}

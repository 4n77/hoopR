import * as Speech from 'expo-speech';
import { spokenDistance, type DistanceUnit } from '@/domain/units';

/** "Make. 6.8 metres. 4 in a row." */
export function shotCallout(made: boolean, distanceM: number | null, streak: number, unit: DistanceUnit): string {
  const parts = [made ? 'Make.' : 'Miss.'];
  if (distanceM != null) parts.push(`${spokenDistance(distanceM, unit)}.`);
  if (made && streak >= 3) parts.push(`${streak} in a row.`);
  return parts.join(' ');
}

let speakingUntil = 0;

/** True while (or just after) the app is talking, so voice commands don't hear our own callouts. */
export function isSpeaking(): boolean {
  return Date.now() < speakingUntil;
}

export function say(text: string) {
  Speech.stop();
  // Rough upper bound until onDone fires: ~80ms per character.
  speakingUntil = Date.now() + 1000 + text.length * 80;
  Speech.speak(text, {
    rate: 1.05,
    pitch: 1.0,
    onDone: () => {
      speakingUntil = Date.now() + 700;
    },
    onStopped: () => {
      speakingUntil = Date.now() + 300;
    },
    onError: () => {
      speakingUntil = 0;
    },
  });
}

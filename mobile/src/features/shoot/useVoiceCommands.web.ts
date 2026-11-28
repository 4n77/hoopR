import type { VoiceCommand } from './voiceCommands';

/** Voice commands need the native recogniser; not available in the web preview. */
export function useVoiceCommands(_enabled: boolean, _onCommand: (c: VoiceCommand) => void) {
  return { listening: false, error: _enabled ? 'NOT AVAILABLE ON WEB' : null };
}

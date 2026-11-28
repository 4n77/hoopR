/** Continuous, on-device voice commands while shooting ("end session", "pause", "make", "miss"). */
import { useEffect, useRef, useState } from 'react';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useLatest } from '@/state/useLatest';
import { parseVoiceCommand, type VoiceCommand } from './voiceCommands';
import { isSpeaking } from './callouts';

/** Starts recognition. Resolves to an error message, or null when listening started. */
async function startRecognition(): Promise<string | null> {
  try {
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) return 'MIC PERMISSION OFF';
    ExpoSpeechRecognitionModule.start({
      lang: 'en-US',
      interimResults: true,
      continuous: true,
      requiresOnDeviceRecognition: ExpoSpeechRecognitionModule.supportsOnDeviceRecognition(),
      contextualStrings: ['end session', 'pause', 'resume', 'make', 'miss', 'undo'],
    });
    return null;
  } catch (e) {
    return String((e as Error)?.message ?? e);
  }
}

export function useVoiceCommands(enabled: boolean, onCommand: (c: VoiceCommand) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handler = useLatest(onCommand);
  const wanted = useLatest(enabled);
  const lastHandled = useRef(0);

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    // Recognisers stop after silence on some devices; keep listening while enabled.
    if (wanted.current) setTimeout(() => wanted.current && startRecognition().then(setError), 400);
  });
  useSpeechRecognitionEvent('error', (e) => setError(e.error));
  useSpeechRecognitionEvent('result', (e) => {
    if (isSpeaking()) return;
    const transcript = e.results[0]?.transcript ?? '';
    const cmd = parseVoiceCommand(transcript.split(' ').slice(-3).join(' '));
    const now = Date.now();
    if (cmd && now - lastHandled.current > 1500) {
      lastHandled.current = now;
      handler.current(cmd);
    }
  });

  useEffect(() => {
    if (enabled) startRecognition().then(setError);
    else ExpoSpeechRecognitionModule.abort();
    return () => ExpoSpeechRecognitionModule.abort();
  }, [enabled]);

  return { listening, error };
}

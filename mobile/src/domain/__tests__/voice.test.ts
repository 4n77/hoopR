import { parseVoiceCommand } from '../../features/shoot/voiceCommands';
import { shotCallout } from '../../features/shoot/callouts';

jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));

describe('voice commands', () => {
  it.each([
    ['End session', 'END'],
    ['ok end the session', 'END'],
    ['pause', 'PAUSE'],
    ['resume', 'RESUME'],
    ['undo', 'UNDO'],
    ['missed', 'MISSED'],
    ['make', 'MADE'],
    ['four in a row', null],
    ['', null],
  ])('%s -> %s', (text, cmd) => {
    expect(parseVoiceCommand(text)).toBe(cmd);
  });

  it('callout text matches the spec', () => {
    expect(shotCallout(true, 6.8, 4, 'm')).toBe('Make. 6.8 metres. 4 in a row.');
    expect(shotCallout(false, 5.2, 0, 'm')).toBe('Miss. 5.2 metres.');
    expect(shotCallout(true, null, 1, 'ft')).toBe('Make.');
  });
});

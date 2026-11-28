/** Player profile (sections 5.1 and 7). */
export type ConsentStatus = 'NONE' | 'GRANTED' | 'WITHDRAWN';
export type Hand = 'LEFT' | 'RIGHT' | null;

export interface Player {
  id: string;
  name: string;
  nickname: string | null;
  photoUri: string | null;
  heightCm: number | null;
  position: string | null;
  hand: Hand;
  usualKit: string | null;
  /** Appearance data is only ever stored when consent is GRANTED (section 8). */
  consentStatus: ConsentStatus;
  consentDate: number | null;
  /** True for the profile that belongs to the app's owner. */
  isMe: boolean;
  createdAt: number;
}

export function displayName(p: Pick<Player, 'name' | 'nickname'>): string {
  return (p.nickname || p.name).toUpperCase();
}

export function newPlayer(fields: Partial<Player> & { name: string }): Player {
  return {
    id: uid(),
    nickname: null,
    photoUri: null,
    heightCm: null,
    position: null,
    hand: null,
    usualKit: null,
    consentStatus: 'NONE',
    consentDate: null,
    isMe: false,
    createdAt: Date.now(),
    ...fields,
  };
}

export function uid(): string {
  const r = () => Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}${r()}${r()}`;
}

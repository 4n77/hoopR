import { Image, View } from 'react-native';
import { colors, Display } from '@/design';
import type { Player } from '@/domain/player';

/** Square photo, or initials in a white outline box. */
export function Avatar({ player, size = 44 }: { player: Pick<Player, 'photoUri' | 'name' | 'nickname'>; size?: number }) {
  if (player.photoUri) return <Image source={{ uri: player.photoUri }} style={{ width: size, height: size, borderWidth: 1, borderColor: colors.line }} accessibilityIgnoresInvertColors />;
  const initials = (player.nickname || player.name)
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2);
  return (
    <View style={{ width: size, height: size, borderWidth: 1, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
      <Display size={size * 0.5}>{initials}</Display>
    </View>
  );
}

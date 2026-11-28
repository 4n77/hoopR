import { Image, View } from 'react-native';
import { colors, Display } from '@/design';
import type { Player } from '@/domain/player';

/** Round photo, or initials on a brand-tinted disc. */
export function Avatar({ player, size = 44 }: { player: Pick<Player, 'photoUri' | 'name' | 'nickname'>; size?: number }) {
  const r = size / 2;
  if (player.photoUri) return <Image source={{ uri: player.photoUri }} style={{ width: size, height: size, borderRadius: r }} accessibilityIgnoresInvertColors />;
  const words = (player.nickname || player.name).trim().split(/\s+/);
  const initials = (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)) || '?';
  return (
    <View style={{ width: size, height: size, borderRadius: r, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Display size={size * 0.42} color={colors.brand}>
        {initials}
      </Display>
    </View>
  );
}

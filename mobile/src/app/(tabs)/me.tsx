import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Body, Button, Card, colors, Display, Header, Icon, Label, ListRow, radius, Screen, SectionTitle, Segmented, space, Toggle } from '@/design';
import { displayName } from '@/domain/player';
import { store } from '@/data/store';
import { useApp } from '@/state/app';
import { Avatar } from '@/features/roster/Avatar';

export default function MeTab() {
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const me = useApp((s) => s.players.find((p) => p.isMe));
  const reload = useApp((s) => s.reloadPlayers);
  const bump = useApp((s) => s.bump);
  const init = useApp((s) => s.init);
  const [erase, setErase] = useState(false);

  return (
    <Screen>
      <Header title="Me" />
      <Pressable onPress={() => router.push(me ? `/player/${me.id}` : '/player/edit?me=1')} style={({ pressed }) => pressed && { opacity: 0.8 }}>
        <Card tone="raised" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          {me ? (
            <Avatar player={me} size={56} />
          ) : (
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" color={colors.brand} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Display size={28}>{me ? displayName(me) : 'Create your profile'}</Display>
            <Body size={13} tone="muted">
              {me ? 'View career' : 'Track your own stats'}
            </Body>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Card>
      </Pressable>

      <SectionTitle>Preferences</SectionTitle>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Label>Units</Label>
          <Segmented options={['m', 'ft'] as const} labels={{ m: 'Metres', ft: 'Feet' }} value={settings.unit} onChange={(unit) => update({ unit })} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Label>Court</Label>
          <Segmented options={['FIBA', 'NBA'] as const} value={settings.defaultCourt} onChange={(defaultCourt) => update({ defaultCourt })} />
        </View>
      </View>
      <Card style={{ marginTop: space.md, paddingVertical: 0 }}>
        <Toggle label="Voice callouts" value={settings.voiceCallouts} onChange={(voiceCallouts) => update({ voiceCallouts })} />
        <Toggle label="Voice commands" value={settings.voiceCommands} onChange={(voiceCommands) => update({ voiceCommands })} />
        <Toggle label="Full-screen camera" value={settings.hudLayout === 'FULL'} onChange={(v) => update({ hudLayout: v ? 'FULL' : 'CORNER' })} />
      </Card>

      <SectionTitle>Privacy</SectionTitle>
      <Card style={{ paddingVertical: 0 }}>
        <Toggle label="Blur guests in exports" value={settings.blurGuestFaces} onChange={(blurGuestFaces) => update({ blurGuestFaces })} />
        <Toggle label="Delete game video after processing" value={settings.autoDeleteRawVideo} onChange={(autoDeleteRawVideo) => update({ autoDeleteRawVideo })} />
        <Toggle label="Share corrections to improve tracking" value={settings.shareCorrections} onChange={(shareCorrections) => update({ shareCorrections })} />
        <ListRow title="Privacy policy" onPress={() => router.push('/privacy')} />
      </Card>

      <View style={{ marginTop: space.xl }}>
        {!erase ? (
          <Button label="Erase all data" variant="ghost" onPress={() => setErase(true)} />
        ) : (
          <Card style={{ gap: space.sm, borderColor: colors.miss, borderRadius: radius.lg }}>
            <Display size={24}>Erase everything on this device?</Display>
            <Button
              label="Erase"
              variant="danger"
              onPress={async () => {
                await store.eraseAll();
                await init();
                await reload();
                bump();
                setErase(false);
              }}
            />
            <Button label="Cancel" variant="ghost" onPress={() => setErase(false)} />
          </Card>
        )}
      </View>
      <Body size={11} tone="faint" align="center" style={{ marginTop: space.lg }}>
        Runback 0.1.0
      </Body>
    </Screen>
  );
}

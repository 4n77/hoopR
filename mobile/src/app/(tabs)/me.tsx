import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Display, Divider, Header, ListRow, Mono, Screen, SectionTitle, Segmented, space, Toggle } from '@/design';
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
      <Header kicker="PROFILE AND SETTINGS" title="ME" />
      {me ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Avatar player={me} size={64} />
          <View style={{ flex: 1 }}>
            <Display size={36}>{displayName(me)}</Display>
            <Mono size={12} tone="secondary" onPress={() => router.push(`/player/${me.id}`)}>
              VIEW CAREER →
            </Mono>
          </View>
        </Card>
      ) : (
        <Button label="CREATE MY PROFILE" onPress={() => router.push('/player/edit?me=1')} />
      )}

      <SectionTitle>UNITS</SectionTitle>
      <Segmented options={['m', 'ft'] as const} labels={{ m: 'METRES', ft: 'FEET' }} value={settings.unit} onChange={(unit) => update({ unit })} />

      <SectionTitle>COURT</SectionTitle>
      <Segmented options={['FIBA', 'NBA'] as const} value={settings.defaultCourt} onChange={(defaultCourt) => update({ defaultCourt })} />

      <SectionTitle>SHOOTING</SectionTitle>
      <Divider />
      <Toggle label="Voice callouts" detail='"Make. 6.8 metres. 4 in a row."' value={settings.voiceCallouts} onChange={(voiceCallouts) => update({ voiceCallouts })} />
      <Toggle label="Voice commands" detail='Say "end session", "pause", "resume", "undo". In manual mode, "make" / "miss".' value={settings.voiceCommands} onChange={(voiceCommands) => update({ voiceCommands })} />
      <Toggle label="Full-screen camera in HUD" detail="Off: camera sits small in a corner." value={settings.hudLayout === 'FULL'} onChange={(v) => update({ hudLayout: v ? 'FULL' : 'CORNER' })} />

      <SectionTitle>PRIVACY AND DATA</SectionTitle>
      <Divider />
      <ListRow title="How RUNBACK handles your data" detail="Plain-language privacy" onPress={() => router.push('/privacy')} />
      <Toggle label="Blur guests in exported clips" detail="Faces of unknown / guest players are blurred." value={settings.blurGuestFaces} onChange={(blurGuestFaces) => update({ blurGuestFaces })} />
      <Toggle label="Delete raw game video after processing" detail="Stats are kept. Clips and focus mode need the video." value={settings.autoDeleteRawVideo} onChange={(autoDeleteRawVideo) => update({ autoDeleteRawVideo })} />
      <Toggle label="Use my corrections to improve tracking" detail="Off by default. Only event corrections, never face data." value={settings.shareCorrections} onChange={(shareCorrections) => update({ shareCorrections })} />

      <View style={{ marginTop: space.xl }}>
        {!erase ? (
          <Button label="ERASE ALL DATA ON THIS PHONE" variant="secondary" onPress={() => setErase(true)} />
        ) : (
          <Card style={{ gap: space.sm }}>
            <Display size={28}>ERASE EVERYTHING?</Display>
            <Mono size={12} tone="secondary">Every session, shot, profile and setting on this phone. This can’t be undone.</Mono>
            <Button
              label="ERASE"
              onPress={async () => {
                await store.eraseAll();
                await init();
                await reload();
                bump();
                setErase(false);
              }}
            />
            <Button label="CANCEL" variant="ghost" onPress={() => setErase(false)} />
          </Card>
        )}
      </View>
      <Mono size={11} tone="secondary" style={{ marginTop: space.lg }}>
        RUNBACK 0.1.0
      </Mono>
    </Screen>
  );
}

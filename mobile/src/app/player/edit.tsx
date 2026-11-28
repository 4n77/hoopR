/** Create or edit a player. Appearance data is only ever kept with recorded consent. */
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Body, Button, Card, colors, Display, fonts, Icon, Label, NavBar, radius, Screen, Segmented, space, Toggle } from '@/design';
import { newPlayer, type Hand } from '@/domain/player';
import { store } from '@/data/store';
import { useApp } from '@/state/app';
import { Avatar } from '@/features/roster/Avatar';

export default function EditPlayer() {
  const { id, me } = useLocalSearchParams<{ id?: string; me?: string }>();
  const players = useApp((s) => s.players);
  const reload = useApp((s) => s.reloadPlayers);
  const existing = players.find((p) => p.id === id);
  const [p, setP] = useState(() => existing ?? newPlayer({ name: '', isMe: me === '1' }));
  const [error, setError] = useState<string | null>(null);

  const set = (patch: Partial<typeof p>) => setP((cur) => ({ ...cur, ...patch }));

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!res.canceled && res.assets[0]) set({ photoUri: res.assets[0].uri });
  };

  const save = async () => {
    if (!p.name.trim()) {
      setError('Add a name');
      return;
    }
    // Only one profile can be "me".
    if (p.isMe) {
      for (const other of players.filter((o) => o.isMe && o.id !== p.id)) await store.upsertPlayer({ ...other, isMe: false });
    }
    await store.upsertPlayer({ ...p, name: p.name.trim(), nickname: p.nickname?.trim() || null });
    await reload();
    router.back();
  };

  return (
    <Screen keyboardShouldPersistTaps="handled">
      <NavBar title={existing ? 'Edit player' : 'New player'} onBack={() => router.back()} />

      <View style={{ alignItems: 'center', gap: space.sm, marginBottom: space.lg }}>
        <Pressable onPress={pickPhoto} accessibilityLabel="Choose photo">
          <Avatar player={{ ...p, name: p.name || '?' }} size={96} />
          <View style={styles.camBadge}>
            <Icon name="camera" size={16} color="#FFFFFF" />
          </View>
        </Pressable>
        <Display size={34}>{p.nickname || p.name || 'New player'}</Display>
      </View>

      <Card style={{ gap: space.md }}>
        <Field label="Name" value={p.name} onChange={(name) => set({ name })} placeholder="James Smith" />
        <Field label="Nickname" value={p.nickname ?? ''} onChange={(nickname) => set({ nickname })} placeholder="Jimmy" />
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <Field label="Height (cm)" value={p.heightCm ? String(p.heightCm) : ''} onChange={(v) => set({ heightCm: v ? Number(v.replace(/[^0-9.]/g, '')) || null : null })} keyboard="numeric" placeholder="188" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Position" value={p.position ?? ''} onChange={(position) => set({ position: position || null })} placeholder="Guard" />
          </View>
        </View>
        <Field label="Usually wears" value={p.usualKit ?? ''} onChange={(usualKit) => set({ usualKit: usualKit || null })} placeholder="Black hoodie" />
        <View style={{ gap: 6 }}>
          <Label>Hand</Label>
          <Segmented<'LEFT' | 'RIGHT' | 'UNKNOWN'> options={['LEFT', 'RIGHT', 'UNKNOWN']} labels={{ LEFT: 'Left', RIGHT: 'Right', UNKNOWN: '—' }} value={p.hand ?? 'UNKNOWN'} onChange={(h) => set({ hand: h === 'UNKNOWN' ? null : (h as Hand) })} />
        </View>
      </Card>

      <Card style={{ marginTop: space.md, paddingVertical: 0 }}>
        <Toggle
          label="Agreed to be recognised"
          detail={p.consentStatus === 'GRANTED' ? 'Auto-matched in future games' : 'Named per game only · no face data saved'}
          value={p.consentStatus === 'GRANTED'}
          onChange={(v) => set(v ? { consentStatus: 'GRANTED', consentDate: Date.now() } : { consentStatus: p.consentStatus === 'GRANTED' ? 'WITHDRAWN' : 'NONE', consentDate: null })}
        />
        <Toggle label="This is me" value={p.isMe} onChange={(isMe) => set({ isMe })} />
      </Card>

      <View style={{ marginTop: space.xl, gap: space.sm }}>
        {error && <Body tone="miss">{error}</Body>}
        <Button label="Save" size="lg" onPress={save} />
      </View>
    </Screen>
  );
}

function Field({ label, value, onChange, placeholder, keyboard }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; keyboard?: 'numeric' }) {
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        keyboardType={keyboard}
        accessibilityLabel={label}
        selectionColor={colors.brand}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  input: { backgroundColor: colors.bg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, color: colors.text, fontFamily: fonts.textMedium, fontSize: 16, paddingHorizontal: space.md, height: 48 },
  camBadge: { position: 'absolute', right: -2, bottom: -2, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.brand, borderWidth: 3, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
});

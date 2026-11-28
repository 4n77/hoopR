/** Create or edit a player profile. Consent is required before any appearance data is kept (section 8). */
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Button, colors, Display, fonts, Icon, Label, Mono, Screen, SectionTitle, Segmented, space, Toggle } from '@/design';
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
      setError('NAME IS REQUIRED');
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
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.lg }}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Icon name="back" />
        </Pressable>
        <Label>{existing ? 'EDIT PROFILE' : 'NEW PROFILE'}</Label>
        <View style={{ width: 24 }} />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Pressable onPress={pickPhoto} accessibilityLabel="Choose photo">
          <Avatar player={{ ...p, name: p.name || '?' }} size={88} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Display size={40}>{p.nickname || p.name || 'NEW PLAYER'}</Display>
          <Mono size={12} tone="secondary" onPress={pickPhoto}>
            {p.photoUri ? 'CHANGE PHOTO' : 'ADD PHOTO'}
          </Mono>
        </View>
      </View>

      <SectionTitle>DETAILS</SectionTitle>
      <Field label="NAME" value={p.name} onChange={(name) => set({ name })} placeholder="James Smith" />
      <Field label="NICKNAME (SHOWN ON VIDEO TAGS)" value={p.nickname ?? ''} onChange={(nickname) => set({ nickname })} placeholder="JIMMY" />
      <Field label="HEIGHT (CM)" value={p.heightCm ? String(p.heightCm) : ''} onChange={(v) => set({ heightCm: v ? Number(v.replace(/[^0-9.]/g, '')) || null : null })} keyboard="numeric" placeholder="188" />
      <Field label="POSITION" value={p.position ?? ''} onChange={(position) => set({ position: position || null })} placeholder="GUARD" />
      <Field label="USUALLY WEARS" value={p.usualKit ?? ''} onChange={(usualKit) => set({ usualKit: usualKit || null })} placeholder="BLACK HOODIE" />
      <Label style={{ marginTop: space.md, marginBottom: space.xs }}>DOMINANT HAND</Label>
      <Segmented<'LEFT' | 'RIGHT' | 'UNKNOWN'> options={['LEFT', 'RIGHT', 'UNKNOWN']} labels={{ UNKNOWN: '—' }} value={p.hand ?? 'UNKNOWN'} onChange={(h) => set({ hand: h === 'UNKNOWN' ? null : (h as Hand) })} />

      <SectionTitle>RECOGNITION</SectionTitle>
      <Toggle
        label="This person has agreed to be recognised in future games."
        detail={p.consentStatus === 'GRANTED' ? `Consent recorded ${p.consentDate ? new Date(p.consentDate).toLocaleDateString() : ''}. Face and body data from confirmed games is stored encrypted, only for matching in your roster.` : 'Off: they can be named for a single game, but no face data is saved and they will not be auto-matched next time.'}
        value={p.consentStatus === 'GRANTED'}
        onChange={(v) => set(v ? { consentStatus: 'GRANTED', consentDate: Date.now() } : { consentStatus: p.consentStatus === 'GRANTED' ? 'WITHDRAWN' : 'NONE', consentDate: null })}
      />
      {p.consentStatus === 'WITHDRAWN' && <Mono size={12} tone="secondary">Consent withdrawn. Saved appearance data for this person will be deleted.</Mono>}
      <Toggle label="This is me" value={p.isMe} onChange={(isMe) => set({ isMe })} />

      <View style={{ marginTop: space.xl, gap: space.sm }}>
        {error && <Mono>{error}</Mono>}
        <Button label="SAVE" onPress={save} />
      </View>
    </Screen>
  );
}

function Field({ label, value, onChange, placeholder, keyboard }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; keyboard?: 'numeric' }) {
  return (
    <View style={{ marginBottom: space.md }}>
      <Label style={{ marginBottom: space.xs }}>{label}</Label>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.disabled}
        keyboardType={keyboard}
        accessibilityLabel={label}
        selectionColor={colors.white}
        style={{ borderWidth: 1, borderColor: colors.line, color: colors.white, fontFamily: fonts.mono, fontSize: 16, paddingHorizontal: space.md, height: 48 }}
      />
    </View>
  );
}

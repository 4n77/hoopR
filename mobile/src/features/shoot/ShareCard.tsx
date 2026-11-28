import { forwardRef } from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Body, colors, Display, HalfCourt, HeatLegend, Label, pctColor, radius, SessionString, space } from '@/design';
import { courtFor } from '@/domain/court';
import { drillTitle } from '@/domain/shooting/drills';
import type { SessionSummary } from '@/domain/shooting/summary';
import type { ShootingSession, Shot } from '@/domain/shooting/types';
import { formatDistance, formatPct } from '@/domain/units';

/** Image card for sharing. */
export const ShareCard = forwardRef<React.ComponentRef<typeof View>, { session: ShootingSession; shots: Shot[]; summary: SessionSummary }>(function ShareCard({ session, shots, summary }, ref) {
  const court = courtFor(session.court);
  const chart = shots.filter((s) => s.location).map((s) => ({ id: s.id, x: s.location!.courtX, y: s.location!.courtY, made: s.made }));
  return (
    <View ref={ref} collapsable={false} style={{ borderRadius: radius.lg + 4, overflow: 'hidden', backgroundColor: colors.bg }}>
      <LinearGradient colors={['#1B1F27', '#0A0C10']} style={{ padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Display size={24} tone="brand">
            Runback
          </Display>
          <Label>{new Date(session.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</Label>
        </View>
        <View>
          <Body weight="bold" tone="muted">
            {drillTitle(session.drill)}
          </Body>
          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
            <Display size={64}>{String(summary.made)}</Display>
            <Display size={40} tone="faint">{`/${summary.attempts}  `}</Display>
            <Display size={64} color={pctColor(summary.pct)}>
              {formatPct(summary.pct)}
            </Display>
          </View>
        </View>
        <HalfCourt court={court} shots={chart} mode="heat" />
        <HeatLegend />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Body size={13} weight="medium">{`Longest ${formatDistance(summary.longestMakeM, session.unit)}`}</Body>
          <Body size={13} weight="medium">{`Streak ${summary.longestStreak}`}</Body>
          <Body size={13} weight="medium">{`3PT ${summary.threes.made}/${summary.threes.attempts}`}</Body>
        </View>
        <SessionString shots={shots} size={10} gap={5} max={120} />
      </LinearGradient>
    </View>
  );
});

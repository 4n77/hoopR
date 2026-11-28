import { forwardRef } from 'react';
import { View } from 'react-native';
import { colors, Display, HalfCourt, Label, Mono, SessionString, space } from '@/design';
import { courtFor } from '@/domain/court';
import { drillTitle } from '@/domain/shooting/drills';
import type { SessionSummary } from '@/domain/shooting/summary';
import type { ShootingSession, Shot } from '@/domain/shooting/types';
import { formatDistance, formatPct } from '@/domain/units';

/** Black and white image card for sharing: Bebas line, O/X chart, session string. */
export const ShareCard = forwardRef<React.ComponentRef<typeof View>, { session: ShootingSession; shots: Shot[]; summary: SessionSummary }>(function ShareCard({ session, shots, summary }, ref) {
  const court = courtFor(session.court);
  return (
    <View ref={ref} collapsable={false} style={{ backgroundColor: colors.black, padding: space.lg, borderWidth: 1, borderColor: colors.white, gap: space.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Display size={28}>RUNBACK</Display>
        <Label>{new Date(session.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</Label>
      </View>
      <Label>{drillTitle(session.drill)}</Label>
      <Display size={52} numberOfLines={1} adjustsFontSizeToFit>{`${summary.made} / ${summary.attempts}  •  ${formatPct(summary.pct)}`}</Display>
      <HalfCourt court={court} shots={shots.filter((s) => s.location).map((s) => ({ id: s.id, x: s.location!.courtX, y: s.location!.courtY, made: s.made }))} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Mono size={12}>LONGEST {formatDistance(summary.longestMakeM, session.unit).toUpperCase()}</Mono>
        <Mono size={12}>STREAK {summary.longestStreak}</Mono>
        <Mono size={12}>3PT {summary.threes.made}/{summary.threes.attempts}</Mono>
      </View>
      <SessionString shots={shots} size={10} gap={5} max={120} />
    </View>
  );
});

import { FIBA, NBA } from '../court';
import { COURT_ZONES, centroid, courtZoneOf, heatFor, zonePolygon, zoneStats } from '../courtZones';
import { spotAt } from '../zones';

describe('court zones', () => {
  it('classifies the 14 zones', () => {
    expect(courtZoneOf(FIBA, spotAt(FIBA, 90, 0.8))).toBe('RIM');
    expect(courtZoneOf(FIBA, spotAt(FIBA, 90, 2.5))).toBe('CLOSE_C');
    expect(courtZoneOf(FIBA, spotAt(FIBA, 150, 2.5))).toBe('CLOSE_L');
    expect(courtZoneOf(FIBA, spotAt(FIBA, 20, 2.5))).toBe('CLOSE_R');
    expect(courtZoneOf(FIBA, spotAt(FIBA, 90, 5))).toBe('MID_C');
    expect(courtZoneOf(FIBA, spotAt(FIBA, 130, 5))).toBe('MID_LC');
    expect(courtZoneOf(FIBA, spotAt(FIBA, 170, 5))).toBe('MID_L');
    expect(courtZoneOf(FIBA, spotAt(FIBA, 50, 5))).toBe('MID_RC');
    expect(courtZoneOf(FIBA, { x: 5, y: 0.5 })).toBe('MID_R');
    expect(courtZoneOf(FIBA, { x: -7, y: 0.6 })).toBe('THREE_L');
    expect(courtZoneOf(FIBA, { x: 7, y: 1 })).toBe('THREE_R');
    expect(courtZoneOf(FIBA, spotAt(FIBA, 90, 7.5))).toBe('THREE_C');
    expect(courtZoneOf(FIBA, spotAt(FIBA, 45, 7.5))).toBe('THREE_RC');
    expect(courtZoneOf(FIBA, spotAt(FIBA, 135, 7.5))).toBe('THREE_LC');
    // 7m straight out is a three on FIBA but a long two on NBA
    expect(courtZoneOf(NBA, spotAt(NBA, 90, 7.0))).toBe('MID_C');
  });

  it('every zone polygon contains its own centroid (zones and drawing agree)', () => {
    for (const id of COURT_ZONES) {
      const c = centroid(zonePolygon(FIBA, id, 9.5));
      expect(courtZoneOf(FIBA, c)).toBe(id);
    }
  });

  it('heat is relative to how hard the zone is', () => {
    expect(heatFor('THREE', 1, 2)).toBe('NONE');
    expect(heatFor('THREE', 2, 10)).toBe('COLD');
    expect(heatFor('THREE', 4, 10)).toBe('NEUTRAL');
    expect(heatFor('THREE', 5, 10)).toBe('HOT');
    expect(heatFor('THREE', 6, 10)).toBe('LETHAL');
    expect(heatFor('RIM', 5, 10)).toBe('COLD');
  });

  it('aggregates shots per zone', () => {
    const stats = zoneStats(FIBA, [
      { ...spotAt(FIBA, 90, 7.5), made: true },
      { ...spotAt(FIBA, 90, 7.5), made: false },
      { ...spotAt(FIBA, 90, 0.5), made: true },
    ]);
    expect(stats.find((z) => z.id === 'THREE_C')).toMatchObject({ made: 1, attempts: 2, pct: 0.5 });
    expect(stats.find((z) => z.id === 'RIM')).toMatchObject({ made: 1, attempts: 1 });
    expect(stats).toHaveLength(14);
  });
});

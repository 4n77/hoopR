import { FIBA, NBA, cornerBreakY, distanceToRing, isBeyondArc, landmarkPosition } from '../court';
import { apply, computeHomography, invert, type Mat3 } from '../homography';
import { angleZone, distanceZone, spotAt } from '../zones';
import { formatDistance } from '../units';

describe('court', () => {
  it('FIBA corner break is ~2.99m from the baseline', () => {
    expect(cornerBreakY(FIBA)).toBeCloseTo(2.99, 2);
  });

  it('classifies 3pt line correctly in the corner and on the arc', () => {
    expect(isBeyondArc(FIBA, { x: 6.7, y: 0.5 })).toBe(true);
    expect(isBeyondArc(FIBA, { x: 6.5, y: 0.5 })).toBe(false);
    expect(isBeyondArc(FIBA, spotAt(FIBA, 90, 6.8))).toBe(true);
    expect(isBeyondArc(FIBA, spotAt(FIBA, 90, 6.6))).toBe(false);
    expect(isBeyondArc(NBA, spotAt(NBA, 90, 7.0))).toBe(false);
  });

  it('free throw line is 4.2m from ring centre on FIBA', () => {
    expect(distanceToRing(FIBA, landmarkPosition(FIBA, 'FT_LINE_LEFT'))).toBeCloseTo(Math.hypot(2.45, 4.225), 3);
  });
});

describe('zones', () => {
  it('distance zones follow the spec table', () => {
    expect(distanceZone(FIBA, spotAt(FIBA, 90, 1.0))).toBe('AT_RIM');
    expect(distanceZone(FIBA, spotAt(FIBA, 90, 2.0))).toBe('SHORT');
    expect(distanceZone(FIBA, spotAt(FIBA, 90, 4.0))).toBe('MID');
    expect(distanceZone(FIBA, spotAt(FIBA, 90, 5.5))).toBe('LONG_MID');
    expect(distanceZone(FIBA, spotAt(FIBA, 90, 7.2))).toBe('THREE');
    // corner three at 6.65m is a three on FIBA
    expect(distanceZone(FIBA, { x: 6.65, y: FIBA.ringY })).toBe('THREE');
  });

  it('angle zones: +x is shooter right', () => {
    expect(angleZone(FIBA, spotAt(FIBA, 5, 5))).toBe('RIGHT_CORNER');
    expect(angleZone(FIBA, spotAt(FIBA, 45, 5))).toBe('RIGHT_WING');
    expect(angleZone(FIBA, spotAt(FIBA, 90, 5))).toBe('CENTRE');
    expect(angleZone(FIBA, spotAt(FIBA, 135, 5))).toBe('LEFT_WING');
    expect(angleZone(FIBA, spotAt(FIBA, 175, 5))).toBe('LEFT_CORNER');
    // behind the backboard clamps to the corner
    expect(angleZone(FIBA, { x: -2, y: 0.5 })).toBe('LEFT_CORNER');
  });

  it('formats metres and feet', () => {
    expect(formatDistance(5.24, 'm')).toBe('5.2m');
    expect(formatDistance(6.858, 'ft')).toBe('22.5ft');
    expect(formatDistance(null, 'm')).toBe('—');
  });
});

describe('homography', () => {
  // A synthetic camera: a known projective map court -> image.
  const truth: Mat3 = [0.04, 0.012, 0.5, -0.002, -0.03, 0.85, 0.0005, 0.06, 1];
  const project = (p: { x: number; y: number }) => apply(truth, p);
  const landmarks = ['BASELINE_LEFT_CORNER', 'BASELINE_RIGHT_CORNER', 'FT_LINE_LEFT', 'FT_LINE_RIGHT'] as const;

  it('recovers court positions from 4 tapped points', () => {
    const pairs = landmarks.map((lm) => {
      const court = landmarkPosition(FIBA, lm);
      return { court, image: project(court) };
    });
    const h = computeHomography(pairs)!;
    expect(h.quality).toBe('FULL');
    expect(h.errorM).toBeLessThan(1e-6);
    const shooter = { x: 3.1, y: 6.4 };
    const back = apply(h.imageToCourt, project(shooter));
    expect(back.x).toBeCloseTo(3.1, 4);
    expect(back.y).toBeCloseTo(6.4, 4);
    const img = apply(h.courtToImage, shooter);
    expect(img.x).toBeCloseTo(project(shooter).x, 6);
  });

  it('uses least squares with 5+ points and tolerates tap noise', () => {
    const lms = [...landmarks, 'TOP_OF_KEY'] as const;
    let seed = 7;
    const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.002;
    const pairs = lms.map((lm) => {
      const court = landmarkPosition(FIBA, lm);
      const im = project(court);
      return { court, image: { x: im.x + noise(), y: im.y + noise() } };
    });
    const h = computeHomography(pairs)!;
    const back = apply(h.imageToCourt, project({ x: 0, y: 7 }));
    expect(Math.hypot(back.x, back.y - 7)).toBeLessThan(0.3);
  });

  it('falls back to affine / similarity with fewer points', () => {
    const affine: Mat3 = [0.05, 0.01, 0.4, -0.01, -0.04, 0.9, 0, 0, 1];
    const pairs = (['BASELINE_LEFT_CORNER', 'BASELINE_RIGHT_CORNER', 'FT_LINE_LEFT'] as const).map((lm) => {
      const court = landmarkPosition(FIBA, lm);
      return { court, image: apply(affine, court) };
    });
    const h3 = computeHomography(pairs)!;
    expect(h3.quality).toBe('AFFINE');
    const p = apply(h3.imageToCourt, apply(affine, { x: 1, y: 4 }));
    expect(p.x).toBeCloseTo(1, 5);
    const h2 = computeHomography(pairs.slice(0, 2))!;
    expect(h2.quality).toBe('SIMILARITY');
    expect(computeHomography(pairs.slice(0, 1))).toBeNull();
  });

  it('inverts matrices', () => {
    const inv = invert(truth)!;
    const p = apply(inv, apply(truth, { x: 2, y: 3 }));
    expect(p.x).toBeCloseTo(2, 8);
    expect(p.y).toBeCloseTo(3, 8);
  });
});

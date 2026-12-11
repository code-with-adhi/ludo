import { describe, expect, it } from 'vitest';
import { boardGeometry } from '../../game/boardGeometry.js';
import { rotatePoint, rotatedViewBox } from './boardUtils.js';

describe('rotatedViewBox', () => {
  it.each([4, 8])('keeps the %i-seat board square and fully visible', (seatCount) => {
    const geometry = boardGeometry(seatCount);
    const angle = -Math.PI / 4;
    const viewBox = rotatedViewBox(geometry, angle);
    const [left, top, width, height] = viewBox;

    expect(width).toBeCloseTo(height, 10);
    const points = [
      ...geometry.track.flatMap((cell) => [cell.center, ...cell.polygon]),
      ...Object.values(geometry.home).flatMap((cells) => cells.flatMap((cell) => [cell.center, ...cell.polygon])),
      ...geometry.centerPolygon,
      ...Object.values(geometry.bases).flatMap((base) => [
        [base.center[0] - base.radius, base.center[1] - base.radius],
        [base.center[0] + base.radius, base.center[1] + base.radius],
        ...base.slots,
      ]),
    ];

    points.forEach((point) => {
      const [x, y] = rotatePoint(point, angle);
      expect(x).toBeGreaterThanOrEqual(left);
      expect(x).toBeLessThanOrEqual(left + width);
      expect(y).toBeGreaterThanOrEqual(top);
      expect(y).toBeLessThanOrEqual(top + height);
    });
  });
});

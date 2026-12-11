import { describe, expect, it } from 'vitest';
import { ARM } from './constants.js';
import { boardGeometry } from './boardGeometry.js';
import { HOME_COLUMN, TRACK } from './fixtures/board4.js';

const seatColors = ['red', 'green', 'yellow', 'blue'];

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function distanceToCell(point, cell) {
  const u = [Math.cos(cell.angle), Math.sin(cell.angle)];
  const v = [-Math.sin(cell.angle), Math.cos(cell.angle)];
  const offset = [point[0] - cell.center[0], point[1] - cell.center[1]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const dx = Math.max(Math.abs(dot(offset, u)) - 0.5, 0);
  const dy = Math.max(Math.abs(dot(offset, v)) - 0.5, 0);
  return Math.hypot(dx, dy);
}

describe('boardGeometry', () => {
  it('matches the hand-checked four-seat track and home lanes', () => {
    const geometry = boardGeometry(4);
    for (let abs = 0; abs < TRACK.length; abs += 1) {
      expect(geometry.track[abs].center[0]).toBeCloseTo(TRACK[abs][1] - 7, 9);
      expect(geometry.track[abs].center[1]).toBeCloseTo(TRACK[abs][0] - 7, 9);
    }

    for (let seat = 0; seat < seatColors.length; seat += 1) {
      const homeCells = geometry.home[`s${seat}`];
      const fixture = HOME_COLUMN[seatColors[seat]];
      for (let index = 0; index < fixture.length; index += 1) {
        expect(homeCells[index].center[0]).toBeCloseTo(fixture[index][1] - 7, 9);
        expect(homeCells[index].center[1]).toBeCloseTo(fixture[index][0] - 7, 9);
      }
    }
  });

  it.each([4, 5, 6, 7, 8])('has valid geometry and bounds for %i seats', (N) => {
    const geometry = boardGeometry(N);
    const L = ARM * N;
    const cells = [...geometry.track, ...Object.values(geometry.home).flat()];

    expect(geometry.track).toHaveLength(L);
    expect(Object.keys(geometry.home)).toHaveLength(N);
    expect(Object.keys(geometry.bases)).toHaveLength(N);

    for (let abs = 0; abs < L; abs += 1) {
      const current = geometry.track[abs];
      const next = geometry.track[(abs + 1) % L];
      expect(current.abs).toBe(abs);
      const step = distance(current.center, next.center);
      expect(step).toBeGreaterThanOrEqual(0.99);
      expect(step).toBeLessThanOrEqual(1.5);
    }

    for (let seat = 0; seat < N; seat += 1) {
      const start = geometry.track[ARM * seat];
      const angle = Math.PI + (2 * Math.PI * seat) / N;
      const inradius = 1.5 / Math.tan(Math.PI / N);
      const expected = [
        Math.cos(angle) * (inradius + 4.5) - Math.sin(angle),
        Math.sin(angle) * (inradius + 4.5) + Math.cos(angle),
      ];
      expect(distance(start.center, expected)).toBeLessThan(1e-9);
      expect(geometry.home[`s${seat}`]).toHaveLength(5);
      expect(geometry.bases[`s${seat}`].slots).toHaveLength(4);
      expect(geometry.finishSlots[`s${seat}`]).toHaveLength(4);
    }

    for (let first = 0; first < cells.length; first += 1) {
      for (let second = first + 1; second < cells.length; second += 1) {
        expect(distance(cells[first].center, cells[second].center)).toBeGreaterThanOrEqual(0.99);
      }
    }

    for (const base of Object.values(geometry.bases)) {
      for (const cell of cells) {
        expect(distanceToCell(base.center, cell)).toBeGreaterThanOrEqual(base.radius);
      }
    }

    const [minX, minY, width, height] = geometry.viewBox;
    const maxX = minX + width;
    const maxY = minY + height;
    const allPoints = [
      ...cells.flatMap((cell) => [cell.center, ...cell.polygon]),
      ...geometry.centerPolygon,
      ...Object.values(geometry.finishSlots).flat(),
      ...Object.values(geometry.bases).flatMap((base) => [
        [base.center[0] - base.radius, base.center[1] - base.radius],
        [base.center[0] + base.radius, base.center[1] + base.radius],
        ...base.slots,
      ]),
    ];
    for (const [x, y] of allPoints) {
      expect(x).toBeGreaterThanOrEqual(minX);
      expect(x).toBeLessThanOrEqual(maxX);
      expect(y).toBeGreaterThanOrEqual(minY);
      expect(y).toBeLessThanOrEqual(maxY);
    }
  });
});

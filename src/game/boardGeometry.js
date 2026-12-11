import { ARM, MAX_SEATS, MIN_SEATS } from './constants.js';
import { seatKey } from './track.js';

const BASE_MAX_RADIUS = 2.6;
const BASE_GAP = 1.5;

const add = (point, vector, scale = 1) => [
  point[0] + vector[0] * scale,
  point[1] + vector[1] * scale,
];

const scale = (vector, amount) => [vector[0] * amount, vector[1] * amount];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function frame(j, N) {
  const angle = Math.PI + (2 * Math.PI * j) / N;
  return {
    angle,
    u: [Math.cos(angle), Math.sin(angle)],
    v: [-Math.sin(angle), Math.cos(angle)],
  };
}

function cellCenter(j, col, k, N, inradius) {
  const { u, v } = frame(j, N);
  return add(scale(v, col), u, inradius + k + 0.5);
}

function cellPolygon(center, angle) {
  const u = [Math.cos(angle), Math.sin(angle)];
  const v = [-Math.sin(angle), Math.cos(angle)];
  return [
    add(add(center, u, 0.5), v, 0.5),
    add(add(center, u, 0.5), v, -0.5),
    add(add(center, u, -0.5), v, -0.5),
    add(add(center, u, -0.5), v, 0.5),
  ];
}

function makeCell(id, rel, j, col, k, N, inradius) {
  const { angle } = frame(j, N);
  const center = cellCenter(j, col, k, N, inradius);
  return { id, rel, center, polygon: cellPolygon(center, angle), angle };
}

function distanceToCell(point, cell) {
  const angle = cell.angle;
  const u = [Math.cos(angle), Math.sin(angle)];
  const v = [-Math.sin(angle), Math.cos(angle)];
  const offset = [point[0] - cell.center[0], point[1] - cell.center[1]];
  const dx = Math.max(Math.abs(dot(offset, u)) - 0.5, 0);
  const dy = Math.max(Math.abs(dot(offset, v)) - 0.5, 0);
  return Math.hypot(dx, dy);
}

function pointsForBounds(geometry) {
  const points = [
    ...geometry.track.flatMap((cell) => [cell.center, ...cell.polygon]),
    ...Object.values(geometry.home).flatMap((cells) =>
      cells.flatMap((cell) => [cell.center, ...cell.polygon])),
    ...geometry.centerPolygon,
    ...Object.values(geometry.finishSlots).flat(),
  ];

  for (const base of Object.values(geometry.bases)) {
    points.push(
      [base.center[0] - base.radius, base.center[1] - base.radius],
      [base.center[0] + base.radius, base.center[1] + base.radius],
      ...base.slots,
    );
  }
  return points;
}

/**
 * Generate track, home-lane, base, and centre geometry for a supported seat count.
 * @param {number} N
 * @returns {{
 *   track: { id: string, abs: number, center: number[], polygon: number[][], angle: number }[],
 *   home: Record<string, { id: string, rel: number, center: number[], polygon: number[][], angle: number }[]>,
 *   bases: Record<string, { center: number[], radius: number, slots: number[][] }>,
 *   centerPolygon: number[][],
 *   finishSlots: Record<string, number[][]>,
 *   viewBox: number[]
 * }}
 */
export function boardGeometry(N) {
  if (!Number.isInteger(N) || N < MIN_SEATS || N > MAX_SEATS) {
    throw new RangeError(`Seat count must be between ${MIN_SEATS} and ${MAX_SEATS}.`);
  }

  const length = ARM * N;
  const inradius = 1.5 / Math.tan(Math.PI / N);
  const track = Array(length);

  for (let j = 0; j < N; j += 1) {
    const armCells = [
      ...Array.from({ length: 6 }, (_, k) => [-1, k]),
      [0, 5],
      ...Array.from({ length: 6 }, (_, index) => [1, 5 - index]),
    ];
    const armStart = (ARM * j - 8 + length) % length;
    for (let index = 0; index < armCells.length; index += 1) {
      const abs = (armStart + index) % length;
      const [col, k] = armCells[index];
      const { angle } = frame(j, N);
      track[abs] = {
        id: `track-${abs}`,
        abs,
        center: cellCenter(j, col, k, N, inradius),
        polygon: cellPolygon(cellCenter(j, col, k, N, inradius), angle),
        angle,
      };
    }
  }

  const home = {};
  for (let j = 0; j < N; j += 1) {
    const seat = seatKey(j);
    home[seat] = Array.from({ length: 5 }, (_, index) =>
      makeCell(`home-${seat}-${index}`, length + index, j, 0, 4 - index, N, inradius));
  }

  const centerPolygon = Array.from({ length: N }, (_, j) => {
    const angle = Math.PI + (2 * Math.PI * j) / N + Math.PI / N;
    const circumradius = inradius / Math.cos(Math.PI / N);
    return [circumradius * Math.cos(angle), circumradius * Math.sin(angle)];
  });

  const finishSlots = {};
  for (let j = 0; j < N; j += 1) {
    const { u, v } = frame(j, N);
    const seat = seatKey(j);
    const inward = scale(u, -0.65);
    finishSlots[seat] = [
      [-0.16, -0.16],
      [-0.16, 0.16],
      [0.16, -0.16],
      [0.16, 0.16],
    ].map(([along, across]) => add(add([0, 0], inward), add(scale(u, along), v, across)));
  }

  const cells = [...track, ...Object.values(home).flat()];
  const bases = {};
  for (let j = 0; j < N; j += 1) {
    const seat = seatKey(j);
    const baseAngle = Math.PI + (2 * Math.PI * j) / N + Math.PI / N;
    const baseDistance = inradius + 6 + BASE_GAP;
    const center = [baseDistance * Math.cos(baseAngle), baseDistance * Math.sin(baseAngle)];
    const nearestCell = Math.min(...cells.map((cell) => distanceToCell(center, cell)));
    const radius = Math.min(BASE_MAX_RADIUS, nearestCell - 0.01);
    const slots = Array.from({ length: 4 }, (_, index) => {
      const angle = baseAngle + (index * Math.PI) / 2;
      const offset = radius * 0.35;
      return [center[0] + offset * Math.cos(angle), center[1] + offset * Math.sin(angle)];
    });
    bases[seat] = { center, radius, slots };
  }

  const geometry = { track, home, bases, centerPolygon, finishSlots };
  const points = pointsForBounds(geometry);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const minX = Math.min(...xs) - 0.5;
  const minY = Math.min(...ys) - 0.5;
  const maxX = Math.max(...xs) + 0.5;
  const maxY = Math.max(...ys) + 0.5;

  return {
    ...geometry,
    viewBox: [minX, minY, maxX - minX, maxY - minY],
  };
}

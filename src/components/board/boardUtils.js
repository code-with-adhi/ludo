import { PALETTE } from '../../game/constants.js';
import { finishedPos, seatKey, toAbsolute, trackLength } from '../../game/track.js';

export const pointString = (points) => points.map(([x, y]) => `${x},${y}`).join(' ');

export function rotatePoint([x, y], angle) {
  return [
    x * Math.cos(angle) - y * Math.sin(angle),
    x * Math.sin(angle) + y * Math.cos(angle),
  ];
}

function allPoints(geometry) {
  return [
    ...geometry.track.flatMap((cell) => [cell.center, ...cell.polygon]),
    ...Object.values(geometry.home).flatMap((cells) =>
      cells.flatMap((cell) => [cell.center, ...cell.polygon])),
    ...geometry.centerPolygon,
    ...Object.values(geometry.finishSlots).flat(),
    ...Object.values(geometry.bases).flatMap((base) => [
      [base.center[0] - base.radius, base.center[1] - base.radius],
      [base.center[0] + base.radius, base.center[1] + base.radius],
      ...base.slots,
    ]),
  ];
}

export function rotatedViewBox(geometry, angle) {
  const points = allPoints(geometry).map((point) => rotatePoint(point, angle));
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const minX = Math.min(...xs) - 0.5;
  const minY = Math.min(...ys) - 0.5;
  const maxX = Math.max(...xs) + 0.5;
  const maxY = Math.max(...ys) + 0.5;
  const side = Math.max(maxX - minX, maxY - minY);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  return [centerX - side / 2, centerY - side / 2, side, side];
}

function tokenPoint(geometry, N, seat, position, index) {
  const length = trackLength(N);
  if (position === 0) return { key: `base-${seat}-${index}`, point: geometry.bases[seat].slots[index] };
  if (position === finishedPos(N)) {
    return { key: `finish-${seat}-${index}`, point: geometry.finishSlots[seat][index] };
  }
  if (position >= length) {
    const cell = geometry.home[seat][position - length];
    return { key: cell.id, point: cell.center };
  }
  const absolute = toAbsolute(N, Number(seat.slice(1)), position);
  return { key: `track-${absolute}`, point: geometry.track[absolute].center };
}

export function placeTokens(geometry, N, state, legalMoves) {
  const legal = new Set(legalMoves.map(({ owner, index }) => `${owner}:${index}`));
  const tokens = [];
  for (let seatIndex = 0; seatIndex < N; seatIndex += 1) {
    const seat = seatKey(seatIndex);
    const positions = state.tokens?.[seat] ?? [0, 0, 0, 0];
    for (let index = 0; index < 4; index += 1) {
      tokens.push({
        ...tokenPoint(geometry, N, seat, positions[index] ?? 0, index),
        seat,
        index,
        position: positions[index] ?? 0,
        color: PALETTE[seatIndex],
        legal: legal.has(`${seat}:${index}`),
      });
    }
  }

  const stacks = new Map();
  for (const token of tokens) {
    const stack = stacks.get(token.key) ?? [];
    stack.push(token);
    stacks.set(token.key, stack);
  }
  return tokens.map((token) => {
    const stack = stacks.get(token.key);
    const index = stack.indexOf(token);
    const angle = (2 * Math.PI * index) / stack.length;
    const offsetRadius = stack.length > 1 ? 0.22 : 0;
    return {
      ...token,
      offset: [Math.cos(angle) * offsetRadius, Math.sin(angle) * offsetRadius],
      radius: Math.max(0.12, 0.3 - stack.length * 0.006),
    };
  });
}

export function landingForMove(geometry, N, state, dice, move) {
  const current = state.tokens?.[move.owner]?.[move.index] ?? 0;
  const position = current === 0 ? 1 : current + dice;
  const length = trackLength(N);
  if (position >= finishedPos(N)) return { point: geometry.finishSlots[move.owner][move.index] };
  if (position >= length) {
    const cell = geometry.home[move.owner][position - length];
    return { point: cell.center, cellId: cell.id };
  }
  const absolute = toAbsolute(N, Number(move.owner.slice(1)), position);
  const cell = geometry.track[absolute];
  return { point: cell.center, cellId: cell.id };
}

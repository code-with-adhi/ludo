import { ARM, PALETTE } from '../../game/constants.js';
import Cell from './Cell.jsx';
import Token from './Token.jsx';
import { pointString } from './boardUtils.js';

/**
 * @param {{ geometry: object, N: number, debug: boolean, rotation: number, tokens: object[], hitRadius: number, highlighted: object | null }} props
 */
export default function BoardScene({ geometry, N, debug, rotation, tokens, hitRadius, highlighted, onMoveToken }) {
  return (
    <g transform={`rotate(${rotation})`}>
      <polygon points={pointString(geometry.centerPolygon)} fill="#202630" />
      {geometry.centerPolygon.map((point, index) => (
        <polygon
          key={`finish-${index}`}
          points={`0,0 ${pointString([point, geometry.centerPolygon[(index + 1) % N]])}`}
          fill={PALETTE[index]}
          fillOpacity="0.28"
          stroke="#0f1115"
          strokeWidth="0.05"
        />
      ))}
      {geometry.track.map((cell) => {
        const isStart = cell.abs % ARM === 0;
        return (
          <Cell
            key={cell.id}
            cell={cell}
            fill={PALETTE[Math.floor(cell.abs / ARM)]}
            fillOpacity={isStart ? 0.48 : 0.24}
            star={cell.abs % ARM === 8}
            debugIndex={debug ? cell.abs : undefined}
            rotation={rotation}
            highlighted={highlighted?.cellId === cell.id}
          />
        );
      })}
      {Object.entries(geometry.home).map(([seat, cells]) =>
        cells.map((cell) => (
          <Cell
            key={cell.id}
            cell={cell}
            fill={PALETTE[Number(seat.slice(1))]}
            fillOpacity={0.32}
            rotation={rotation}
            highlighted={highlighted?.cellId === cell.id}
          />
        )))}
      <polygon
        points={pointString(geometry.centerPolygon)}
        fill="none"
        stroke="#090b0f"
        strokeWidth="0.08"
      />
      {Object.entries(geometry.bases).map(([seat, base]) => (
        <g key={seat}>
          <circle
            cx={base.center[0]}
            cy={base.center[1]}
            r={base.radius}
            fill={PALETTE[Number(seat.slice(1))]}
            fillOpacity="0.2"
            stroke={PALETTE[Number(seat.slice(1))]}
            strokeWidth="0.12"
          />
          {base.slots.map(([x, y], index) => (
            <circle
              key={`${seat}-slot-${index}`}
              cx={x}
              cy={y}
              r={Math.min(0.2, base.radius * 0.1)}
              fill={PALETTE[Number(seat.slice(1))]}
              fillOpacity="0.7"
            />
          ))}
        </g>
      ))}
      {tokens.map((token) => (
        <Token
          key={`${token.seat}-${token.index}`}
          point={token.point}
          seat={token.seat}
          position={token.position}
          offset={token.offset}
          color={token.color}
          index={token.index}
          radius={token.radius}
          hitRadius={hitRadius}
          legal={token.legal}
          rotation={rotation}
          transitionDuration={token.transitionDuration}
          onActivate={() => onMoveToken({ owner: token.seat, index: token.index })}
        />
      ))}
      {highlighted?.point && (
        <circle
          cx={highlighted.point[0]}
          cy={highlighted.point[1]}
          r="0.48"
          fill="none"
          stroke="#fef08a"
          strokeWidth="0.14"
          pointerEvents="none"
        />
      )}
    </g>
  );
}

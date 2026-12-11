const points = (polygon) => polygon.map(([x, y]) => `${x},${y}`).join(' ');

function starPoints([x, y]) {
  return Array.from({ length: 10 }, (_, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    const radius = index % 2 === 0 ? 0.27 : 0.12;
    return `${x + Math.cos(angle) * radius},${y + Math.sin(angle) * radius}`;
  }).join(' ');
}

/**
 * @param {{ cell: object, fill: string, fillOpacity?: number, star?: boolean, debugIndex?: number, rotation?: number, highlighted?: boolean }} props
 */
export default function Cell({
  cell,
  fill,
  fillOpacity = 1,
  star = false,
  debugIndex,
  rotation = 0,
  highlighted = false,
}) {
  const [x, y] = cell.center;
  return (
    <g>
      <defs>
        <clipPath id={`tile-clip-${cell.id}`}>
          <polygon points={points(cell.polygon)} />
        </clipPath>
      </defs>
      <polygon
        points={points(cell.polygon)}
        fill={fill}
        fillOpacity={fillOpacity}
        stroke="#090b0f"
        strokeWidth="0.07"
      />
      <image
        href="/sprites/tile.svg"
        x={x - 0.5}
        y={y - 0.5}
        width="1"
        height="1"
        clipPath={`url(#tile-clip-${cell.id})`}
        className="pixel-art-sprite"
        pointerEvents="none"
        onError={(event) => {
          event.currentTarget.style.display = 'none';
        }}
      />
      {star && <polygon points={starPoints(cell.center)} fill="#f8fafc" fillOpacity="0.85" />}
      {highlighted && (
        <polygon points={points(cell.polygon)} fill="none" stroke="#fef08a" strokeWidth="0.14" />
      )}
      {debugIndex !== undefined && (
        <text
          x={x}
          y={y + 0.1}
          textAnchor="middle"
          fontSize="0.3"
          fill="#ffffff"
          transform={`rotate(${-rotation} ${x} ${y})`}
          pointerEvents="none"
        >
          {debugIndex}
        </text>
      )}
    </g>
  );
}

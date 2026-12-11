/**
 * @param {{ point: number[], seat: string, color: string, index: number, position: number, radius: number, hitRadius: number, legal: boolean, rotation: number, offset: number[], transitionDuration?: number }} props
 */
export default function Token({
  point,
  seat,
  color,
  index,
  position,
  radius,
  hitRadius,
  legal,
  rotation,
  offset,
  transitionDuration = 0,
  onActivate = () => {},
}) {
  const x = point[0] + offset[0];
  const y = point[1] + offset[1];
  return (
    <g
      data-token={`${seat}:${index}`}
      data-token-position={position}
      transform={`translate(${x} ${y})`}
      className={legal
        ? 'token-transform focus-visible:outline focus-visible:outline-2 focus-visible:outline-white'
        : 'token-transform'}
      role={legal ? 'button' : undefined}
      tabIndex={legal ? 0 : undefined}
      aria-label={legal ? `Move token ${index + 1}` : undefined}
      onClick={(event) => {
        if (legal && event.detail === 0) onActivate();
      }}
      onKeyDown={(event) => {
        if (legal && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onActivate();
        }
      }}
      style={transitionDuration ? { transition: `transform ${transitionDuration}ms linear` } : undefined}
    >
      {legal && (
        <circle
          data-token-hit="true"
          cx="0"
          cy="0"
          r={hitRadius}
          fill="transparent"
          pointerEvents="all"
        />
      )}
      <circle
        cx="0"
        cy="0"
        r={radius}
        fill={color}
        stroke="#f8fafc"
        strokeWidth="0.08"
        className={legal ? 'token-pulse' : ''}
        pointerEvents="none"
      />
      <image
        href="/sprites/token.svg"
        x={-radius}
        y={-radius}
        width={radius * 2}
        height={radius * 2}
        className="pixel-art-sprite"
        pointerEvents="none"
        onError={(event) => {
          event.currentTarget.style.display = 'none';
        }}
      />
      <text
        x="0"
        y={radius * 0.34}
        textAnchor="middle"
        fontSize={radius}
        fontWeight="700"
        fill="#0f1115"
        transform={`rotate(${-rotation} 0 ${radius * 0.34})`}
        pointerEvents="none"
      >
        {index + 1}
      </text>
    </g>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { boardGeometry } from '../../game/boardGeometry.js';
import usePinchZoom from '../../hooks/usePinchZoom.js';
import BoardScene from './BoardScene.jsx';
import { landingForMove, placeTokens, rotatePoint, rotatedViewBox } from './boardUtils.js';
import useTokenAnimation from './useTokenAnimation.js';

/**
 * @param {{ N: number, mySeat: number, state: object, legalMoves: object[], dice: number | null, onMoveToken: Function, highlightedMove?: object | null, onHighlight?: Function, debug?: boolean }} props
 */
export default function Board({
  N,
  mySeat,
  state,
  legalMoves,
  dice,
  onMoveToken,
  highlightedMove = null,
  onHighlight = () => {},
  debug = false,
}) {
  const geometry = useMemo(() => boardGeometry(N), [N]);
  const rotationRadians = Math.PI / 2 - (Math.PI + (2 * Math.PI * mySeat) / N + Math.PI / N);
  const rotation = (rotationRadians * 180) / Math.PI;
  const initialViewBox = useMemo(() => rotatedViewBox(geometry, rotationRadians), [geometry, rotationRadians]);
  const zoom = usePinchZoom(initialViewBox);
  const tokenAnimation = useTokenAnimation(state, N);
  const [svgWidth, setSvgWidth] = useState(380);
  const tokens = useMemo(
    () => placeTokens(geometry, N, tokenAnimation.state, legalMoves).map((token) => ({
      ...token,
      transitionDuration: tokenAnimation.durations[`${token.seat}:${token.index}`] ?? 0,
    })),
    [geometry, N, tokenAnimation.state, tokenAnimation.durations, legalMoves],
  );
  const hitRadius = Math.max(0.3, (22 * zoom.viewBox[2]) / svgWidth);
  const highlighted = highlightedMove && dice !== null
    ? landingForMove(geometry, N, state, dice, highlightedMove)
    : null;

  useEffect(() => {
    const svg = zoom.svgRef.current;
    if (!svg) return undefined;
    const updateWidth = () => setSvgWidth(svg.getBoundingClientRect().width || 380);
    updateWidth();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }
    const observer = new ResizeObserver(updateWidth);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [zoom.svgRef]);

  function nearestMove(event) {
    const point = zoom.clientToView(event.clientX, event.clientY);
    if (!point) return null;
    const localPoint = rotatePoint([point.x, point.y], -rotationRadians);
    let nearest = null;
    let nearestDistance = hitRadius;
    for (const token of tokens) {
      if (!token.legal) continue;
      const x = token.point[0] + token.offset[0];
      const y = token.point[1] + token.offset[1];
      const tokenDistance = Math.hypot(localPoint[0] - x, localPoint[1] - y);
      if (tokenDistance <= nearestDistance) {
        nearest = { owner: token.seat, index: token.index };
        nearestDistance = tokenDistance;
      }
    }
    return nearest;
  }

  function handlePointerDown(event) {
    zoom.onPointerDown(event);
    onHighlight(nearestMove(event));
  }

  function handlePointerUp(event) {
    const isTap = zoom.onPointerUp(event);
    if (isTap) {
      const move = nearestMove(event);
      if (move) onMoveToken(move);
    }
    onHighlight(null);
  }

  const [width, height] = zoom.viewBox.slice(2);

  return (
    <div className="relative mx-auto w-full max-w-[680px]">
      <svg
        ref={zoom.svgRef}
        viewBox={zoom.viewBox.join(' ')}
        role="group"
        aria-label={`${N}-seat Ludo board`}
        className="block h-auto w-full touch-none select-none rounded-[1.65rem] border border-white/10 bg-[#101815] shadow-[inset_0_1px_0_#ffffff12,0_18px_48px_#0005]"
        style={{ aspectRatio: `${width} / ${height}` }}
        onPointerDown={handlePointerDown}
        onPointerMove={(event) => {
          zoom.onPointerMove(event);
          if (event.buttons !== 0) onHighlight(null);
        }}
        onPointerUp={handlePointerUp}
        onPointerCancel={zoom.onPointerCancel}
        onDoubleClick={zoom.onDoubleClick}
      >
        <BoardScene
          geometry={geometry}
          N={N}
          debug={debug}
          rotation={rotation}
          tokens={tokens}
          hitRadius={hitRadius}
          highlighted={highlighted}
          onMoveToken={onMoveToken}
        />
      </svg>
      <button
        type="button"
        onClick={zoom.fit}
        className="absolute right-2 top-2 min-h-11 rounded-xl border border-slate-600 bg-slate-900/90 px-4 text-sm font-semibold text-slate-100 shadow"
      >
        Fit
      </button>
    </div>
  );
}

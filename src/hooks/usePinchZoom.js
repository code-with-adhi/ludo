import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/**
 * @param {[number, number, number, number]} initialViewBox
 */
export default function usePinchZoom(initialViewBox) {
  const baseViewBox = useMemo(() => [...initialViewBox], initialViewBox);
  const [viewBox, setViewBox] = useState(baseViewBox);
  const svgRef = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef(null);

  useEffect(() => {
    setViewBox(baseViewBox);
    gesture.current = null;
    pointers.current.clear();
  }, [baseViewBox]);

  const clampBox = useCallback((box) => {
    const [baseX, baseY, baseWidth, baseHeight] = baseViewBox;
    const width = clamp(box[2], baseWidth / 4, baseWidth);
    const height = width * (baseHeight / baseWidth);
    return [
      clamp(box[0], baseX, baseX + baseWidth - width),
      clamp(box[1], baseY, baseY + baseHeight - height),
      width,
      height,
    ];
  }, [baseViewBox]);

  const fit = useCallback(() => setViewBox(baseViewBox), [baseViewBox]);

  const clientToView = useCallback((clientX, clientY) => {
    const node = svgRef.current;
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    const [x, y, width, height] = viewBox;
    const scale = Math.min(rect.width / width, rect.height / height);
    const offsetX = (rect.width - width * scale) / 2;
    const offsetY = (rect.height - height * scale) / 2;
    return {
      x: x + (clientX - rect.left - offsetX) / scale,
      y: y + (clientY - rect.top - offsetY) / scale,
    };
  }, [viewBox]);

  const onPointerDown = useCallback((event) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.current.size >= 2) {
      const [a, b] = Array.from(pointers.current.values());
      const center = midpoint(a, b);
      const rect = event.currentTarget.getBoundingClientRect();
      gesture.current = {
        mode: 'pinch',
        startBox: viewBox,
        startDistance: Math.max(distance(a, b), 1),
        anchorX: viewBox[0] + ((center.x - rect.left) / rect.width) * viewBox[2],
        anchorY: viewBox[1] + ((center.y - rect.top) / rect.height) * viewBox[3],
      };
    } else {
      gesture.current = {
        mode: 'tap',
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startBox: viewBox,
        moved: false,
      };
    }
    event.preventDefault();
  }, [viewBox]);

  const onPointerMove = useCallback((event) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const currentGesture = gesture.current;
    const rect = event.currentTarget.getBoundingClientRect();

    if (currentGesture.mode === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = Array.from(pointers.current.values());
      const factor = currentGesture.startDistance / Math.max(distance(a, b), 1);
      const width = clamp(currentGesture.startBox[2] * factor, baseViewBox[2] / 4, baseViewBox[2]);
      const height = width * (baseViewBox[3] / baseViewBox[2]);
      const center = midpoint(a, b);
      const relX = (center.x - rect.left) / rect.width;
      const relY = (center.y - rect.top) / rect.height;
      setViewBox(clampBox([
        currentGesture.anchorX - relX * width,
        currentGesture.anchorY - relY * height,
        width,
        height,
      ]));
      return;
    }

    if (currentGesture.pointerId !== event.pointerId) return;
    const dx = event.clientX - currentGesture.startX;
    const dy = event.clientY - currentGesture.startY;
    if (Math.hypot(dx, dy) > 4) currentGesture.moved = true;
    if (!currentGesture.moved) return;

    currentGesture.mode = 'pan';
    setViewBox(clampBox([
      currentGesture.startBox[0] - (dx / rect.width) * currentGesture.startBox[2],
      currentGesture.startBox[1] - (dy / rect.height) * currentGesture.startBox[3],
      currentGesture.startBox[2],
      currentGesture.startBox[3],
    ]));
  }, [baseViewBox, clampBox]);

  const onPointerUp = useCallback((event) => {
    const currentGesture = gesture.current;
    const isTap = currentGesture?.mode === 'tap' && !currentGesture.moved;
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
    return Boolean(isTap);
  }, []);

  const onPointerCancel = useCallback((event) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
  }, []);

  const onDoubleClick = useCallback((event) => {
    if (event.target.closest?.('[data-token-hit]')) return;
    event.preventDefault();
    const anchor = clientToView(event.clientX, event.clientY);
    if (!anchor) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = (event.clientX - rect.left) / rect.width;
    const relY = (event.clientY - rect.top) / rect.height;
    const width = Math.max(baseViewBox[2] / 4, viewBox[2] / 2);
    const height = width * (baseViewBox[3] / baseViewBox[2]);
    setViewBox(clampBox([anchor.x - relX * width, anchor.y - relY * height, width, height]));
  }, [baseViewBox, clampBox, clientToView, viewBox]);

  return {
    svgRef,
    viewBox,
    fit,
    clientToView,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onDoubleClick,
  };
}

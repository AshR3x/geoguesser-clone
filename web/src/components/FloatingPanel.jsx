import { useCallback, useEffect, useRef, useState } from 'react';
import { GripIcon } from './Icon.jsx';

const MIN_W = 300;
const MIN_H = 220;
const MARGIN = 8;
const DEFAULT_W = 1049;
const DEFAULT_H = 598;
const STORAGE_KEY = 'geoguess.mapPanelRect';

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

function loadRect() {
  const fallback = () => {
    const w = Math.min(DEFAULT_W, window.innerWidth - 2 * MARGIN);
    const h = Math.min(DEFAULT_H, window.innerHeight - 96);
    return { x: window.innerWidth - w - 16, y: window.innerHeight - h - 16, w, h };
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!saved) return fallback();
    const w = clamp(saved.w, MIN_W, window.innerWidth - 2 * MARGIN);
    const h = clamp(saved.h, MIN_H, window.innerHeight - 2 * MARGIN);
    return {
      w,
      h,
      x: clamp(saved.x, MARGIN, Math.max(MARGIN, window.innerWidth - w - MARGIN)),
      y: clamp(saved.y, MARGIN, Math.max(MARGIN, window.innerHeight - h - MARGIN)),
    };
  } catch {
    return fallback();
  }
}

// Free-form panel: drag the top bar to move it, drag the bottom-right corner
// to resize it. Position and size are remembered across reloads.
export default function FloatingPanel({ title = 'Map', children, footer }) {
  const [rect, setRect] = useState(loadRect);
  const dragState = useRef(null);
  const resizeState = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rect));
    } catch {
      // storage may be unavailable - not critical
    }
  }, [rect]);

  const onPointerMove = useCallback((event) => {
    if (dragState.current) {
      const { startX, startY, origX, origY } = dragState.current;
      setRect((r) => ({
        ...r,
        x: clamp(origX + event.clientX - startX, MARGIN, window.innerWidth - r.w - MARGIN),
        y: clamp(origY + event.clientY - startY, MARGIN, window.innerHeight - r.h - MARGIN),
      }));
    } else if (resizeState.current) {
      const { startX, startY, origW, origH } = resizeState.current;
      setRect((r) => ({
        ...r,
        w: clamp(origW + event.clientX - startX, MIN_W, window.innerWidth - r.x - MARGIN),
        h: clamp(origH + event.clientY - startY, MIN_H, window.innerHeight - r.y - MARGIN),
      }));
    }
  }, []);

  const endInteraction = useCallback(() => {
    dragState.current = null;
    resizeState.current = null;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', endInteraction);
  }, [onPointerMove]);

  useEffect(() => endInteraction, [endInteraction]);

  useEffect(() => {
    const onWindowResize = () =>
      setRect((r) => ({
        ...r,
        x: clamp(r.x, MARGIN, Math.max(MARGIN, window.innerWidth - r.w - MARGIN)),
        y: clamp(r.y, MARGIN, Math.max(MARGIN, window.innerHeight - r.h - MARGIN)),
      }));
    window.addEventListener('resize', onWindowResize);
    return () => window.removeEventListener('resize', onWindowResize);
  }, []);

  function beginDrag(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    dragState.current = { startX: event.clientX, startY: event.clientY, origX: rect.x, origY: rect.y };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endInteraction);
  }

  function beginResize(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    resizeState.current = { startX: event.clientX, startY: event.clientY, origW: rect.w, origH: rect.h };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endInteraction);
  }

  return (
    <div
      className="map-panel"
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
    >
      <div className="panel-handle" onPointerDown={beginDrag} title="Drag to move">
        <span className="grip">
          <GripIcon size={14} />
        </span>
        <span>{title}</span>
        <span className="panel-meta">drag · resize</span>
      </div>
      <div className="panel-body">{children}</div>
      {footer && <div className="map-footer">{footer}</div>}
      <div className="resize-handle" onPointerDown={beginResize} title="Drag to resize" />
    </div>
  );
}

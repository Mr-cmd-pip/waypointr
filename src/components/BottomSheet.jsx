import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';

/** Snap points as visible heights. */
const SNAPS = /** @type {const} */ (['peek', 'half', 'full']);
const heightFor = (snap, vh) => (snap === 'peek' ? 168 : snap === 'half' ? Math.round(vh * 0.52) : vh - 56);

/**
 * Mobile bottom sheet with three snap points. Drag the header (touch or
 * mouse), or use the handle button / arrow keys.
 * @param {{snap:'peek'|'half'|'full', onSnap:(s:'peek'|'half'|'full')=>void, header:import('react').ReactNode, children:import('react').ReactNode, onHeight?:(px:number)=>void}} props
 */
export default function BottomSheet({ snap, onSnap, header, children, onHeight }) {
  const [vh, setVh] = useState(() => window.innerHeight);
  const [drag, setDrag] = useState(/** @type {number|null} */ (null)); // live height while dragging
  const liveHeight = useRef(/** @type {number|null} */ (null));
  const headerRef = useRef(null);
  const pointerCleanup = useRef(null);
  const start = useRef({ y: 0, h: 0, t: 0, moved: false, down: false });

  useEffect(() => {
    const on = () => setVh(window.visualViewport?.height || window.innerHeight);
    on();
    window.visualViewport?.addEventListener('resize', on);
    addEventListener('resize', on);
    return () => {
      window.visualViewport?.removeEventListener('resize', on);
      removeEventListener('resize', on);
    };
  }, []);
  useEffect(() => () => pointerCleanup.current?.(), []);

  const height = drag ?? heightFor(snap, vh);
  const full = heightFor('full', vh);
  const hidden = Math.max(0, full - height);
  useEffect(() => { if (drag === null) onHeight?.(heightFor(snap, vh)); }, [snap, vh, drag, onHeight]);

  const onPointerDown = (e) => {
    if (e.button !== 0 || e.target.closest('a,button:not([data-handle]),input,select,textarea')) return;
    liveHeight.current = null;
    start.current = { y: e.clientY, h: heightFor(snap, vh), t: performance.now(), moved: false, down: true };
    const pointerId = e.pointerId;
    const cleanup = () => {
      document.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('pointercancel', onCancel, true);
      if (pointerCleanup.current === cleanup) pointerCleanup.current = null;
    };
    const onMove = (event) => {
      if (!start.current.down || event.pointerId !== pointerId) return;
      const dy = start.current.y - event.clientY;
      if (!start.current.moved) {
        if (Math.abs(dy) < 6) return;
        // Listen at document level so a quick swipe may leave the small handle
        // before the browser dispatches its next pointermove.
        start.current.moved = true;
        event.preventDefault();
        try { headerRef.current?.setPointerCapture(pointerId); } catch { /* keep document listeners as the fallback */ }
      }
      const nextHeight = Math.min(vh - 40, Math.max(96, start.current.h + dy));
      liveHeight.current = nextHeight;
      setDrag(nextHeight);
    };
    const onCancel = (event) => {
      if (event.pointerId !== pointerId) return;
      start.current.down = false;
      liveHeight.current = null;
      setDrag(null);
      cleanup();
    };
    const onUp = (event) => {
      if (event.pointerId !== pointerId) return;
      start.current.down = false;
      const draggedHeight = liveHeight.current;
      cleanup();
      if (draggedHeight === null) return;
      const dt = Math.max(1, performance.now() - start.current.t);
      const v = (start.current.y - event.clientY) / dt; // px/ms, + = up
      let next;
      if (Math.abs(v) > 0.5) {
        const i = SNAPS.indexOf(snap);
        next = SNAPS[Math.max(0, Math.min(2, i + (v > 0 ? 1 : -1)))];
      } else {
        next = SNAPS.reduce((best, s) => (Math.abs(heightFor(s, vh) - draggedHeight) < Math.abs(heightFor(best, vh) - draggedHeight) ? s : best), snap);
      }
      liveHeight.current = null;
      setDrag(null);
      onSnap(next);
    };
    pointerCleanup.current = cleanup;
    document.addEventListener('pointermove', onMove, { capture: true, passive: false });
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', onCancel, true);
  };

  const cycle = () => onSnap(snap === 'full' ? 'peek' : SNAPS[SNAPS.indexOf(snap) + 1]);
  const onKey = (e) => {
    const i = SNAPS.indexOf(snap);
    if (e.key === 'ArrowUp') { e.preventDefault(); onSnap(SNAPS[Math.min(2, i + 1)]); }
    if (e.key === 'ArrowDown') { e.preventDefault(); onSnap(SNAPS[Math.max(0, i - 1)]); }
  };

  return (
    <section
      aria-label="WayPointr panel"
      data-sheet-snap={snap}
      className="fixed inset-x-0 bottom-0 z-20 flex flex-col rounded-t-2xl border-t border-[var(--border)] bg-[var(--bg)] shadow-[0_-8px_30px_rgb(0_0_0/0.18)]"
      // Fixed full height, moved with transform (compositor-only, no layout per frame)
      style={{
        height: full,
        transform: `translateY(${hidden}px)`,
        transition: drag === null ? 'transform 260ms cubic-bezier(.2,.8,.2,1)' : 'none',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      <div
        ref={headerRef}
        className="shrink-0 touch-none select-none"
        onPointerDown={onPointerDown}
      >
        <button
          type="button"
          data-handle
          onClick={cycle}
          onKeyDown={onKey}
          aria-label={snap === 'full' ? 'Collapse panel, currently fully expanded' : `Expand panel, currently ${snap === 'half' ? 'half open' : 'collapsed'}`}
          aria-expanded={snap !== 'peek'}
          aria-controls="waypointr-panel-content"
          aria-keyshortcuts="ArrowUp ArrowDown"
          className="mx-auto flex h-11 w-full items-center justify-center"
        >
          <span className="h-1.5 w-10 rounded-full bg-[var(--border)]" />
        </button>
        {header}
      </div>
      {/* pad by the off-screen part so the end of the content can always scroll into view */}
      <div id="waypointr-panel-content" className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-4" style={{ paddingBottom: hidden + 24 }}>{children}</div>
    </section>
  );
}

BottomSheet.propTypes = {
  snap: PropTypes.oneOf(SNAPS).isRequired,
  onSnap: PropTypes.func.isRequired,
  header: PropTypes.node,
  children: PropTypes.node,
  onHeight: PropTypes.func,
};

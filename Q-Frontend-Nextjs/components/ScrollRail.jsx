import { useEffect, useRef, useState } from 'react';
export default function ScrollRail({ id, className, children, dots = false }) {
  const rail = useRef(null),
    drag = useRef(null),
    blockClick = useRef(false);
  const [page, setPage] = useState(0),
    [last, setLast] = useState(0),
    [active, setActive] = useState(false),
    [paused, setPaused] = useState(false);
  function stride() {
    const cards = rail.current.children;
    return cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : 1;
  }
  function sync() {
    const r = rail.current;
    setLast(Math.round((r.scrollWidth - r.clientWidth) / stride()));
    setPage(Math.round(r.scrollLeft / stride()));
  }
  function go(next) {
    rail.current.scrollTo({
      left: ((next + last + 1) % (last + 1)) * stride(),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  useEffect(() => {
    const resize = new ResizeObserver(sync);
    resize.observe(rail.current);
    const visible = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting));
    visible.observe(rail.current);
    return () => {
      resize.disconnect();
      visible.disconnect();
    };
  }, []);
  useEffect(() => {
    if (!active || paused || !last || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      if (!document.hidden && !rail.current.parentElement.matches(':focus-within')) go(page + 1);
    }, 5000);
    return () => clearInterval(timer);
  }, [active, paused, last, page]);
  return (
    <>
      <div
        id={id}
        className={className}
        ref={rail}
        onScroll={sync}
        onDragStart={(e) => e.preventDefault()}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onPointerDown={(e) => {
          blockClick.current = false;
          if (e.pointerType === 'mouse' && e.button === 0) drag.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (drag.current !== null && Math.abs(e.clientX - drag.current) > 6) {
            blockClick.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        }}
        onPointerUp={(e) => {
          if (drag.current !== null) {
            const dx = e.clientX - drag.current;
            if (Math.abs(dx) > 24) go(page + (dx < 0 ? 1 : -1));
            drag.current = null;
          }
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onPointerLeave={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) drag.current = null;
        }}
        onClickCapture={(e) => {
          if (blockClick.current && e.detail) {
            e.preventDefault();
            e.stopPropagation();
          }
          blockClick.current = false;
        }}
      >
        {children}
      </div>
      {dots && last > 0 && (
        <div className="campaign-dots" role="group" aria-label="Choose blog cards">
          {Array.from({ length: last + 1 }, (_, i) => (
            <button
              key={i}
              aria-label={'Show articles from position ' + (i + 1)}
              aria-pressed={i === page}
              onClick={() => go(i)}
            />
          ))}
        </div>
      )}
    </>
  );
}

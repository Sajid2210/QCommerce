import { useRef, useState } from 'react';
import { photo } from '../lib/catalog.mjs';

export default function ProductGallery({ p }) {
  const [index, setIndex] = useState(0),
    viewer = useRef(null),
    start = useRef(null),
    skipClick = useRef(false),
    thumbs = useRef(null);
  let views = (p.images || [])
    .map((image, i) => ({
      src: typeof image === 'string' ? image : image.src,
      label: image.alt || 'Image ' + (i + 1),
    }))
    .filter((v) => v.src);
  if (Array.isArray(p.images) && !views.length) views = [{ src: photo(p), label: p.name }];
  if (!views.length)
    views = ['Full view', 'Centre detail', 'Side detail'].map((label, i) => ({
      src: photo(p),
      label,
      style: i
        ? { transform: 'scale(1.9)', transformOrigin: i === 1 ? '50% 50%' : '78% 53%' }
        : undefined,
    }));
  const view = views[index];
  function select(i) {
    const next = (i + views.length) % views.length;
    setIndex(next);
    const row = thumbs.current,
      btn = row?.children[next];
    if (btn && row.scrollWidth > row.clientWidth)
      row.scrollLeft = btn.offsetLeft - (row.clientWidth - btn.offsetWidth) / 2;
  }
  const gestures = {
    onPointerDown(e) {
      if (e.button !== 0) return;
      start.current = [e.clientX, e.clientY];
      skipClick.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerCancel() {
      start.current = null;
    },
    onPointerUp(e) {
      if (!start.current) return;
      const dx = e.clientX - start.current[0],
        dy = e.clientY - start.current[1];
      if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
        select(index + (dx < 0 ? 1 : -1));
        skipClick.current = true;
      }
      start.current = null;
    },
  };
  const image = (v) => <img src={v.src} alt="" draggable={false} style={v.style} />;
  return (
    <section className="pdp-stage" aria-label={p.name + ' image gallery'}>
      <button
        id="productArt"
        aria-haspopup="dialog"
        aria-label={'Enlarge ' + p.name + ' - ' + view.label}
        {...gestures}
        onClick={(e) => {
          if (!skipClick.current || !e.detail) viewer.current.showModal();
        }}
      >
        {image(view)}
      </button>
      <div className="pdp-gallery-nav" ref={thumbs} role="group" aria-label="Choose product image">
        {views.length > 1 &&
          views.map((v, i) => (
            <button
              key={i}
              aria-pressed={i === index}
              onClick={() => select(i)}
              aria-label={'Show ' + v.label}
            >
              <span>{image(v)}</span>
            </button>
          ))}
      </div>
      <dialog
        id="productViewer"
        ref={viewer}
        aria-label={p.name + ' image gallery'}
        onKeyDown={(e) => {
          if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
            e.preventDefault();
            select(index + (e.key === 'ArrowRight' ? 1 : -1));
          }
        }}
      >
        <div id="viewerImage" role="img" aria-label={p.name + ', ' + view.label} {...gestures}>
          {image(view)}
        </div>
        <button id="viewerClose" onClick={() => viewer.current.close()} aria-label="Close gallery">
          ×
        </button>
        {views.length > 1 && (
          <>
            <button id="viewerPrev" aria-label="Previous image" onClick={() => select(index - 1)}>
              ❮
            </button>
            <button id="viewerNext" aria-label="Next image" onClick={() => select(index + 1)}>
              ❯
            </button>
          </>
        )}
      </dialog>
    </section>
  );
}

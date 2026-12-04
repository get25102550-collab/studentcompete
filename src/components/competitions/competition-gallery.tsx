"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/**
 * Extra images of a competition: a grid of thumbnails; tapping one opens it full screen
 * in a native <dialog>, with previous/next buttons, arrow keys and swipe on phones.
 */
export function CompetitionGallery({ images, title }: { images: string[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const n = images.length;

  const show = useCallback((i: number) => setOpen(((i % n) + n) % n), [n]);
  const close = useCallback(() => dlg.current?.close(), []);

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open !== null && !d.open) {
      d.showModal();
      // iOS Safari still scrolls the page behind a modal dialog.
      document.documentElement.style.overflow = "hidden";
    }
  }, [open]);

  useEffect(() => () => { document.documentElement.style.overflow = ""; }, []);

  if (!n) return null;
  const cur = open ?? 0;

  return (
    <>
      <ul className="list-reset comp-gallery" data-count={Math.min(n, 4)}>
        {images.map((src, i) => (
          <li key={src}>
            <button type="button" className="comp-gallery__thumb" onClick={() => show(i)} aria-label={`ดูภาพที่ ${i + 1} จาก ${n}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`ภาพเพิ่มเติม: ${title}`} loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
      </ul>

      <dialog ref={dlg} className="comp-lightbox" aria-label={`ภาพเพิ่มเติม: ${title}`}
        onClose={() => { setOpen(null); document.documentElement.style.overflow = ""; }}
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        onKeyDown={(e) => { if (e.key === "ArrowRight") show(cur + 1); else if (e.key === "ArrowLeft") show(cur - 1); }}
        onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
        onTouchEnd={(e) => {
          const x0 = touchX.current;
          touchX.current = null;
          const x1 = e.changedTouches[0]?.clientX;
          if (x0 == null || x1 == null || n < 2) return;
          if (x1 - x0 > 50) show(cur - 1);
          else if (x0 - x1 > 50) show(cur + 1);
        }}>
        {open !== null && (
          <div className="comp-lightbox__frame" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={images[cur]} src={images[cur]} alt={`ภาพเพิ่มเติม: ${title}`} className="comp-lightbox__img" />
            <div className="comp-lightbox__bar">
              <span className="comp-lightbox__count">{cur + 1} / {n}</span>
              <button type="button" className="comp-lightbox__btn" onClick={close} aria-label="ปิด" autoFocus><X size={20} aria-hidden /></button>
            </div>
            {n > 1 && (
              <>
                <button type="button" className="comp-lightbox__btn comp-lightbox__nav comp-lightbox__nav--prev" onClick={() => show(cur - 1)} aria-label="ภาพก่อนหน้า"><ChevronLeft size={24} aria-hidden /></button>
                <button type="button" className="comp-lightbox__btn comp-lightbox__nav comp-lightbox__nav--next" onClick={() => show(cur + 1)} aria-label="ภาพถัดไป"><ChevronRight size={24} aria-hidden /></button>
              </>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}

"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { PosterImg } from "@/components/ui/poster-img";

/**
 * Full-screen image viewer in a native <dialog>: previous/next buttons, arrow keys,
 * swipe on phones, Esc or tapping the dark area to close. Shows the whole image, never cropped.
 */
function Lightbox({ images, index, label, onIndex }: { images: string[]; index: number | null; label: string; onIndex: (i: number | null) => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const n = images.length;
  const show = useCallback((i: number) => onIndex(((i % n) + n) % n), [n, onIndex]);
  const close = useCallback(() => dlg.current?.close(), []);

  useEffect(() => {
    const d = dlg.current;
    if (d && index !== null && !d.open) {
      d.showModal();
      // iOS Safari still scrolls the page behind a modal dialog.
      document.documentElement.style.overflow = "hidden";
    }
  }, [index]);
  useEffect(() => () => { document.documentElement.style.overflow = ""; }, []);

  const cur = index ?? 0;
  return (
    <dialog ref={dlg} className="comp-lightbox" aria-label={label}
      onClose={() => { onIndex(null); document.documentElement.style.overflow = ""; }}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      onKeyDown={(e) => { if (n < 2) return; if (e.key === "ArrowRight") show(cur + 1); else if (e.key === "ArrowLeft") show(cur - 1); }}
      onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        const x0 = touchX.current;
        touchX.current = null;
        const x1 = e.changedTouches[0]?.clientX;
        if (x0 == null || x1 == null || n < 2) return;
        if (x1 - x0 > 50) show(cur - 1);
        else if (x0 - x1 > 50) show(cur + 1);
      }}>
      {index !== null && (
        <div className="comp-lightbox__frame" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={images[cur]} src={images[cur]} alt={label} className="comp-lightbox__img" />
          <div className="comp-lightbox__bar">
            <span className="comp-lightbox__count">{n > 1 ? `${cur + 1} / ${n}` : ""}</span>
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
  );
}

/** The official poster at its own shape (nothing cut off); tap to see it full screen. */
export function PosterZoom({ src, title }: { src: string; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const alt = `โปสเตอร์ทางการ: ${title}`;
  return (
    <>
      <button type="button" className="comp-poster" onClick={() => setOpen(0)} aria-label="ดูโปสเตอร์เต็มจอ">
        <PosterImg src={src} alt={alt} decoding="async" sizes="(max-width: 899px) 100vw, 480px" />
      </button>
      <Lightbox images={[src]} index={open} label={alt} onIndex={setOpen} />
    </>
  );
}

/** Extra images of a competition: whole-image thumbnails; tapping one opens the viewer. */
export function CompetitionGallery({ images, title }: { images: string[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const n = images.length;
  if (!n) return null;
  return (
    <>
      <ul className="list-reset comp-gallery" data-count={Math.min(n, 4)}>
        {images.map((src, i) => (
          <li key={src}>
            <button type="button" className="comp-gallery__thumb" onClick={() => setOpen(i)} aria-label={`ดูภาพที่ ${i + 1} จาก ${n}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`ภาพเพิ่มเติม: ${title}`} loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
      </ul>
      <Lightbox images={images} index={open} label={`ภาพเพิ่มเติม: ${title}`} onIndex={setOpen} />
    </>
  );
}

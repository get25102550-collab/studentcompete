"use client";
import { useCallback, useState } from "react";
import { getImageProps } from "next/image";
import { isOptimizablePoster } from "@/lib/poster-image";

type Props = {
  src: string;
  alt: string;
  /** Rendered width of the image at each breakpoint, as in the HTML sizes attribute. */
  sizes: string;
  loading?: "lazy" | "eager";
  decoding?: "async" | "auto" | "sync";
  className?: string;
};

/**
 * A poster <img> that loads a resized copy through Vercel image optimization and
 * keeps the same element, classes and alt text as before, so the page looks the
 * same. If the resized copy fails (for example the monthly quota is used up) it
 * falls back to the original file.
 */
export function PosterImg({ src, alt, sizes, loading, decoding, className }: Props) {
  const [failed, setFailed] = useState(false);
  // The error can fire before React hydrates; check the element once it is attached.
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img && img.complete && img.naturalWidth === 0 && img.currentSrc) setFailed(true);
  }, []);

  if (failed || !isOptimizablePoster(src)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} loading={loading} decoding={decoding} className={className} />;
  }
  // width/height only satisfy getImageProps; they are not put on the element, CSS sizes it as before.
  const { props } = getImageProps({ src, alt, sizes, width: 1200, height: 1600 });
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={ref} src={props.src} srcSet={props.srcSet} sizes={props.sizes} alt={alt}
      loading={loading} decoding={decoding} className={className} onError={() => setFailed(true)} />
  );
}

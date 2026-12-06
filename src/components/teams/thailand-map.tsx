"use client";
import { useMemo, useOptimistic, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { MAP_H, MAP_W, PROVINCE_SHAPES } from "@/lib/geo/thailand-shapes";
import { REGIONS, regionOf, type RegionId } from "@/lib/geo/thailand";

type Box = [number, number, number, number];

const SHAPE_OF = new Map(PROVINCE_SHAPES.map((s) => [s.name, s]));

function unionBox(names: string[]): Box {
  let b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const n of names) {
    const s = SHAPE_OF.get(n);
    if (!s) continue;
    b = [Math.min(b[0], s.b[0]), Math.min(b[1], s.b[1]), Math.max(b[2], s.b[2]), Math.max(b[3], s.b[3])];
  }
  return b;
}

/** Where each region's pin sits: the middle of its provinces' pin points, nudged into land. */
const REGION_PIN: Record<RegionId, [number, number]> = Object.fromEntries(REGIONS.map((r) => {
  const pts = r.provinces.map((p) => SHAPE_OF.get(p)!.c);
  const x = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const y = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  // Nearest province pin point to the mean, so the pin never lands in the sea (the south curves).
  const near = pts.reduce((best, p) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(best[0] - x, best[1] - y) ? p : best));
  return [r.id, near];
})) as Record<RegionId, [number, number]>;

const REGION_BOX = Object.fromEntries(REGIONS.map((r) => [r.id, unionBox(r.provinces)])) as Record<RegionId, Box>;

/** Scale and offset that fit a box into the map frame, with some room around it. */
function fit(box: Box | null) {
  if (!box) return { k: 1, x: 0, y: 0 };
  const pad = 14;
  const w = box[2] - box[0] + pad * 2, h = box[3] - box[1] + pad * 2;
  const k = Math.min(MAP_W / w, MAP_H / h, 6);
  const x = (MAP_W - k * w) / 2 - k * (box[0] - pad);
  const y = (MAP_H - k * h) / 2 - k * (box[1] - pad);
  return { k, x, y };
}

export type MapSelection = { region: RegionId | null; province: string | null; schoolProvince: string | null };

/**
 * Thailand map for the teammate finder. Starts with one pin per region (how many
 * students are open to invites there); a region pin zooms in to pins per province.
 * Pins set the same filters as the dropdowns, and whatever the filters pick is
 * highlighted on the map.
 */
export function ThailandMap({ counts, selected, unplaced }: { counts: Record<string, number>; selected: MapSelection; unplaced: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const focusRegion = selected.region ?? regionOf(selected.province ?? selected.schoolProvince);
  // Zoom follows the filters in the URL; while a pin's navigation loads, show the new zoom straight away.
  const [zoom, setZoom] = useOptimistic<RegionId | null>(focusRegion);

  const regionCount = useMemo(() => Object.fromEntries(REGIONS.map((r) => [r.id, r.provinces.reduce((a, p) => a + (counts[p] ?? 0), 0)])) as Record<RegionId, number>, [counts]);
  const total = Object.values(regionCount).reduce((a, b) => a + b, 0);
  const view = fit(zoom ? REGION_BOX[zoom] : null);
  const zoomRegion = zoom ? REGIONS.find((r) => r.id === zoom)! : null;
  // A picked province or school's province is lit; a picked region gets a softer tint.
  const lit = selected.province ?? selected.schoolProvince;
  const area = new Set(selected.region ? REGIONS.find((r) => r.id === selected.region)!.provinces : []);

  const go = (region: RegionId | null, province: string | null) => {
    const next = new URLSearchParams(params.toString());
    next.delete("inst");
    if (region) next.set("region", region); else next.delete("region");
    if (province) next.set("province", province); else next.delete("province");
    const qs = next.toString();
    start(() => { setZoom(region); router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }); });
  };

  const pickRegion = (id: RegionId) => go(id, null);
  const pickProvince = (name: string) => go(regionOf(name), selected.province === name ? null : name);
  const back = () => go(null, null);

  // Pins keep the same size on screen whatever the zoom.
  const pinScale = 1 / view.k;

  return (
    <div className="tm-map sc-night" aria-busy={pending || undefined}>
      <div className="tm-map__head">
        <div style={{ minWidth: 0 }}>
          <p className="tm-map__title">{zoomRegion ? zoomRegion.name : "ทั่วประเทศไทย"}</p>
          <p className="tm-map__sub">
            {total > 0
              ? <>{zoomRegion ? regionCount[zoomRegion.id] : total} คนเปิดรับคำเชิญเข้าทีม</>
              : "ยังไม่มีนักเรียนที่เปิดรับคำเชิญในพื้นที่นี้"}
          </p>
        </div>
        {zoom && (
          <button type="button" className="sc-btn sc-btn--outline sc-btn--sm" onClick={back}>
            <ArrowLeft size={14} aria-hidden="true" />ดูทั้งประเทศ
          </button>
        )}
      </div>
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className="tm-map__svg" role="group" aria-label="แผนที่ประเทศไทย แสดงจำนวนนักเรียนที่เปิดรับคำเชิญในแต่ละพื้นที่">
        <g className="tm-map__view" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          {PROVINCE_SHAPES.map((s) => {
            const r = regionOf(s.name);
            const inZoom = !zoom || r === zoom;
            const on = lit === s.name;
            return (
              <path key={s.name} d={s.d} vectorEffect="non-scaling-stroke"
                className={`tm-prov${on ? " is-lit" : area.has(s.name) ? " is-area" : ""}${inZoom ? "" : " is-out"}${zoom && inZoom ? " is-pickable" : ""}`}
                onClick={zoom && inZoom ? () => pickProvince(s.name) : !zoom && r ? () => pickRegion(r) : undefined}>
                <title>{counts[s.name] ? `${s.name} · ${counts[s.name]} คน` : s.name}</title>
              </path>
            );
          })}
          {!zoom && REGIONS.map((r) => regionCount[r.id] > 0 && (
            <Pin key={r.id} at={REGION_PIN[r.id]} scale={pinScale} count={regionCount[r.id]} label={r.name} big
              active={selected.region === r.id} onClick={() => pickRegion(r.id)} />
          ))}
          {zoomRegion && zoomRegion.provinces.map((p) => (counts[p] ?? 0) > 0 && (
            <Pin key={p} at={SHAPE_OF.get(p)!.c} scale={pinScale} count={counts[p]} label={p}
              active={selected.province === p || (!selected.province && selected.schoolProvince === p)} onClick={() => pickProvince(p)} />
          ))}
        </g>
      </svg>
      <p className="tm-map__note">
        {zoom ? "กดหมุดจังหวัดเพื่อดูรายชื่อนักเรียนในจังหวัดนั้น" : "กดหมุดภาคเพื่อขยายดูรายจังหวัด"}
        {unplaced > 0 && <> · อีก {unplaced} คนยังระบุจังหวัดไม่ได้จากชื่อสถานศึกษา</>}
      </p>
    </div>
  );
}

function Pin({ at, scale, count, label, active, big, onClick }: { at: [number, number]; scale: number; count: number; label: string; active?: boolean; big?: boolean; onClick: () => void }) {
  const r = big ? 15 : 11;
  return (
    <g className={`tm-pin${active ? " is-active" : ""}`} style={{ transform: `translate(${at[0]}px, ${at[1]}px) scale(${scale})` }}
      role="button" tabIndex={0} aria-label={`${label} ${count} คน`} aria-pressed={active}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}>
      <title>{`${label} · ${count} คน`}</title>
      {/* Teardrop pin whose tip touches the place. */}
      <path className="tm-pin__body" d={`M0 0 C ${-r * 0.35} ${-r * 0.9} ${-r} ${-r * 1.25} ${-r} ${-r * 2} A ${r} ${r} 0 1 1 ${r} ${-r * 2} C ${r} ${-r * 1.25} ${r * 0.35} ${-r * 0.9} 0 0 Z`} />
      <text className="tm-pin__count" x={0} y={-r * 2} dy="0.35em" textAnchor="middle" fontSize={count > 99 ? r * 0.78 : r * 0.95}>{count > 999 ? "999+" : count}</text>
      {big && <text className="tm-pin__label" x={0} y={8} dy="0.9em" textAnchor="middle">{label.replace("ภาค", "")}</text>}
    </g>
  );
}

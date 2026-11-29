import { Skeleton, SkeletonCard } from "@/components/ui/feedback";

export default function Loading() {
  return (
    <div className="stack" aria-busy="true" aria-label="กำลังโหลด" style={{ padding: "8px 0" }}>
      <Skeleton width={280} height={28} />
      <Skeleton width="60%" height={16} />
      <div className="grid-3"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
    </div>
  );
}

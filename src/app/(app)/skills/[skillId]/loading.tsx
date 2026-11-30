import { TwoCol } from "@/components/ui/page";
import { CardSkeleton, ListRowsSkeleton, PageSkeleton, SkelBadge, SkelButton, SkelText } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <PageSkeleton eyebrow title={300} description={1} actions={1} meta={<div className="row" style={{ marginTop: 4 }}><SkelBadge width={110} /></div>}>
      <TwoCol>
        <div className="stack" style={{ gap: 24, minWidth: 0 }}>
          <CardSkeleton title="ระดับปัจจุบัน" subtitle>
            <span className="sc-skel" style={{ display: "block", height: 8, borderRadius: 999 }} />
            <SkelText cls="sc-body-sm" width="90%" />
            <div style={{ padding: "16px 20px", border: "1px solid var(--color-border)", borderRadius: 8 }}>
              <SkelText cls="sc-overline" width={140} />
              <SkelText cls="sc-body" lines={2} last="60%" style={{ marginTop: 6 }} />
            </div>
            <div className="stack-sm"><SkelText cls="sc-overline" width={200} /><SkelText cls="sc-body" width="80%" /></div>
          </CardSkeleton>
          <CardSkeleton title="หลักฐานที่ใช้" subtitle="ผลประเมินและผลงานที่เชื่อมกับทักษะนี้">
            <ListRowsSkeleton rows={3} secondary={false} trailing="badge" padding="10px 0" />
            <div className="row"><SkelButton size="sm" width={110} /></div>
          </CardSkeleton>
        </div>
        <div className="stack">
          <CardSkeleton title="ขั้นตอนถัดไป">
            <SkelText cls="sc-body-sm" lines={2} last="60%" />
            <div><SkelButton size="sm" width={140} /></div>
            <div className="develop-choice"><div className="row" style={{ justifyContent: "space-between" }}><SkelText cls="sc-body-sm" width="45%" style={{ flex: 1 }} /><SkelButton size="sm" width={150} /></div></div>
          </CardSkeleton>
        </div>
      </TwoCol>
    </PageSkeleton>
  );
}

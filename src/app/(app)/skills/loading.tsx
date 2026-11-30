import { LinkButton } from "@/components/ui/core";
import { CardSkeleton, PageSkeleton, SkelBadge, SkelText } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <PageSkeleton title="รายงานทักษะ" description="ระดับทักษะตามกรอบสมรรถนะ 5 ด้าน แยกชัดเจนระหว่างระดับที่ประเมินตนเอง ระดับที่ผ่านการประเมิน และระดับที่มีหลักฐานรองรับ"
      actions={<LinkButton href="/assessments">ทำแบบประเมิน</LinkButton>}>
      {[0, 1, 2, 3, 4].map((d) => (
        <CardSkeleton key={d} title subtitle>
          <div className="divided">
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr) auto", gap: 16, alignItems: "center", padding: "14px 0" }}>
                <div style={{ minWidth: 0 }}>
                  <SkelText cls="sc-body" width={["60%", "45%", "70%"][i]} />
                  <SkelText cls="sc-body-sm" width="35%" />
                </div>
                <span className="sc-skel" style={{ display: "block", height: 8, borderRadius: 999 }} />
                <SkelBadge width={96} />
              </div>
            ))}
          </div>
        </CardSkeleton>
      ))}
    </PageSkeleton>
  );
}

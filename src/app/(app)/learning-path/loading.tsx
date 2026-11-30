import { LinkButton } from "@/components/ui/core";
import { CardSkeleton, PageSkeleton, SkelBadge, SkelText } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <PageSkeleton title="เส้นทางการเรียนรู้" description="หัวข้อที่ต้องศึกษาก่อน เพื่อให้พร้อมทำแบบประเมินทักษะระดับที่คุณเลือก หาแหล่งเรียนรู้ได้เองตามสะดวก ทำทีละขั้นแล้วติ๊กว่าเสร็จ"
      actions={<LinkButton href="/assessments" variant="outline">เลือกทักษะที่จะพัฒนา</LinkButton>}>
      <CardSkeleton title subtitle action="button">
        <div className="sc-progress">
          <div className="sc-progress__head"><span className="sc-progress__label">ความคืบหน้า</span><SkelText cls="" width={70} style={{ lineHeight: "20px" }} /></div>
          <div className="sc-progress__track" />
        </div>
        <ol className="list-reset">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} style={{ display: "grid", gridTemplateColumns: "40px minmax(0,1fr)", gap: 12 }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <span className="sc-skel" style={{ width: 32, height: 32, borderRadius: 999, flex: "none" }} />
                {i < 3 && <span style={{ flex: 1, width: 1, minHeight: 20, background: "var(--color-border-strong)" }} />}
              </div>
              <div style={{ padding: "4px 0 20px" }} className="stack-sm">
                <div className="row"><SkelText cls="sc-body" width={220} /><SkelBadge width={64} /></div>
                <SkelText cls="sc-body-sm" lines={2} width="80%" last="50%" />
              </div>
            </li>
          ))}
        </ol>
      </CardSkeleton>
    </PageSkeleton>
  );
}

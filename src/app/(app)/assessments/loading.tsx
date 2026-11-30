import { CardSkeleton, PageSkeleton, SkelButton, SkelText } from "@/components/ui/skeletons";

const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(320px,100%),1fr))", gap: 16 } as const;

function SkillCard() {
  return (
    <CardSkeleton title subtitle action="badge">
      <div className="stack-sm">
        {[0, 1].map((i) => (
          <div key={i} className="stack-sm" style={{ gap: 2 }}>
            <div className="row" style={{ justifyContent: "space-between" }}><SkelText cls="sc-body-sm" width={i ? 150 : 190} /><SkelButton size="sm" width={84} /></div>
            <SkelText cls="sc-body-sm" width="55%" style={{ paddingLeft: 22 }} />
          </div>
        ))}
        <div className="develop-choice">
          <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}><SkelText cls="sc-body-sm" width="55%" style={{ flex: 1 }} /><SkelButton size="sm" width={150} /></div>
        </div>
      </div>
    </CardSkeleton>
  );
}

export default function Loading() {
  return (
    <PageSkeleton title="แบบประเมินทักษะ" description="เลือกทักษะ แล้วกดเริ่มทำแบบประเมิน ทำซ้ำได้ ผลเดิมเก็บไว้ในประวัติ กด “เลือกพัฒนาทักษะนี้” เพื่อให้ระบบสร้างเส้นทางการเรียนรู้ ว่าต้องศึกษาอะไรก่อนจึงจะพร้อมทำแบบประเมินระดับถัดไป และติดตามความคืบหน้าได้ กดชื่อทักษะเพื่อดูเนื้อหาที่ออกสอบในแต่ละระดับ">
      <section className="stack">
        <h2 className="sc-h3">แนะนำตามความสนใจของคุณ</h2>
        <SkelText cls="sc-body-sm" width="60%" />
        <div style={grid}>{[0, 1, 2, 3].map((i) => <SkillCard key={i} />)}</div>
      </section>
    </PageSkeleton>
  );
}

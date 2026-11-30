import { PageSkeleton, SkelText } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <PageSkeleton narrow title="การแจ้งเตือน" description="แจ้งเมื่อมีคำขอเข้าทีม คำเชิญ งานที่ได้รับมอบหมาย และผลการตรวจงาน">
      <section className="sc-card sc-card--compact" aria-hidden="true">
        <ul className="list-reset divided">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} style={{ padding: "12px 4px", display: "flex", gap: 10 }}>
              <div className="stack-sm" style={{ gap: 2, flex: 1 }}>
                <SkelText cls="sc-body" width={["65%", "50%", "72%"][i % 3]} />
                <SkelText cls="sc-body-sm" width="85%" />
                <SkelText cls="sc-body-sm" width={110} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </PageSkeleton>
  );
}

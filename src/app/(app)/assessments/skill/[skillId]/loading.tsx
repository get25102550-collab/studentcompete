import { CardSkeleton, PageSkeleton, SkelBadge, SkelButton, SkelText } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <PageSkeleton eyebrow title={300} description={1} actions={2} meta={<div className="row" style={{ marginTop: 4 }}><SkelBadge width={110} /></div>}>
      <CardSkeleton title="ทักษะนี้คืออะไร">
        <SkelText cls="sc-body" lines={2} last="70%" />
        <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ด้านล่างคือเนื้อหาที่แบบประเมินแต่ละระดับวัด ใช้เป็นรายการหัวข้อที่ต้องศึกษา ส่วนแหล่งเรียนรู้เลือกได้เองตามที่สะดวก</p>
      </CardSkeleton>
      <div className="level-content">
        {[1, 2, 3, 4].map((l) => (
          <CardSkeleton key={l} title subtitle>
            <div className="stack-sm">
              <div><span className="sc-overline">ผ่านระดับนี้แล้วจะทำได้</span><SkelText cls="sc-body" width="85%" style={{ marginTop: 4 }} /></div>
              <div>
                <span className="sc-overline">เนื้อหาที่ออกสอบ</span>
                <SkelText cls="sc-body" lines={3} width="75%" last="50%" style={{ marginTop: 6 }} />
              </div>
            </div>
          </CardSkeleton>
        ))}
      </div>
      <CardSkeleton><div className="row" style={{ justifyContent: "space-between" }}><SkelText cls="sc-body-sm" width="50%" style={{ flex: 1 }} /><SkelButton size="sm" width={150} /></div></CardSkeleton>
    </PageSkeleton>
  );
}

import { CompetitionCardSkeleton, PageSkeleton, SkelText } from "@/components/ui/skeletons";
import { Grid } from "@/components/ui/page";

export default function Loading() {
  return (
    <PageSkeleton title="การแข่งขันที่เหมาะกับคุณ" description="คำนวณจากระดับการศึกษา ชั้นปี ระดับทักษะที่ประเมินแล้ว และความสนใจของคุณ ทุกคำแนะนำมีเหตุผลกำกับ">
      <section className="stack">
        <SkelText cls="sc-h3" width={220} />
        <SkelText cls="sc-body-sm" width="50%" style={{ margin: "-8px 0 0" }} />
        <Grid min={240}>{Array.from({ length: 4 }, (_, i) => <CompetitionCardSkeleton key={i} metaLines={2} reason />)}</Grid>
      </section>
    </PageSkeleton>
  );
}

import { ArrowRight, ClipboardCheck, Sparkles } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/core";
import { Grid, SectionTitle, TwoCol } from "@/components/ui/page";
import { CardSkeleton, CompetitionCardSkeleton, ListRowsSkeleton, PageSkeleton, SkelBadge, SkelButton, SkelText, StatCardSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <PageSkeleton title={220} description="สรุปทักษะ การแข่งขัน และทีมของคุณในสัปดาห์นี้"
      meta={<div className="row" style={{ marginTop: 4 }}><SkelBadge width={150} /></div>}
      actions={<><LinkButton href="/assessments" variant="outline" icon={ClipboardCheck}>ทำแบบประเมินทักษะของคุณ</LinkButton><LinkButton href="/competitions/matches" icon={Sparkles}>ดูงานแข่งที่เหมาะสมกับคุณ</LinkButton></>}>
      <Grid min={200}>
        <StatCardSkeleton label="ทักษะที่ประเมินแล้ว" caption />
        <StatCardSkeleton label="หลักฐานพิสูจน์ทักษะ" caption />
        <StatCardSkeleton label="ทีมที่เข้าร่วม" />
        <StatCardSkeleton label="การแข่งขันที่บันทึกไว้" />
      </Grid>
      <TwoCol>
        <div className="stack" style={{ gap: 24, minWidth: 0 }}>
          <section className="sc-card" style={{ gap: 12 }} aria-hidden="true">
            <SkelBadge width={104} />
            <SkelText cls="sc-card__title" width="50%" style={{ fontSize: 17 }} />
            <SkelText cls="sc-body-sm" width="85%" />
            <div><SkelButton size="sm" width={140} /></div>
          </section>
          <CardSkeleton title subtitle="สรุปจากข้อมูลในบัญชีของคุณเท่านั้น">
            <SkelText cls="sc-body-sm" lines={2} last="70%" />
            <div><SkelButton width={210} /></div>
          </CardSkeleton>
          <SectionTitle action={<LinkButton href="/competitions/matches" variant="ghost" size="sm" iconRight={ArrowRight}>ดูทั้งหมด</LinkButton>}>การแข่งขันที่เหมาะกับคุณ</SectionTitle>
          <Grid min={220}>{[0, 1, 2].map((i) => <CompetitionCardSkeleton key={i} metaLines={2} />)}</Grid>
        </div>
        <div className="stack">
          <CardSkeleton title="ภาพรวมทักษะ" action="button"><ListRowsSkeleton rows={4} secondary={false} trailing="badge" padding="0" divided={false} /></CardSkeleton>
          <CardSkeleton title="ใกล้ถึงกำหนดสมัคร" subtitle="จากการแข่งขันที่คุณบันทึกไว้"><SkelText cls="sc-body-sm" lines={2} /></CardSkeleton>
          <CardSkeleton title="เส้นทางการเรียนรู้" subtitle><SkelText cls="sc-body-sm" width="80%" /></CardSkeleton>
        </div>
      </TwoCol>
    </PageSkeleton>
  );
}

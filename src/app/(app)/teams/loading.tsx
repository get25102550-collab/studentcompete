import { Plus } from "@/components/ui/icons";
import { LinkButton, LinkTabs } from "@/components/ui/core";
import { Grid } from "@/components/ui/page";
import { TEAM_TABS } from "@/lib/data/teams";
import { CardSkeleton, PageSkeleton, SkelBadge, SkelButton, SkelText } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <PageSkeleton title="ทีม" description="หาทีมที่กำลังรับสมาชิก ชวนเพื่อนที่มีทักษะเสริมกัน และทำงานร่วมกันในพื้นที่ทำงานส่วนตัวของทีม"
      actions={<LinkButton href="/teams/new" icon={Plus}>สร้างทีม</LinkButton>}>
      <LinkTabs tabs={TEAM_TABS} active="find" />
      <div className="filter-bar" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }} aria-hidden="true">
        <span className="sc-skel" style={{ display: "block", flex: "1 1 240px", height: 40, borderRadius: "var(--radius-control)" }} />
        <span className="sc-skel" style={{ display: "block", flex: "0 1 260px", height: 40, borderRadius: "var(--radius-control)" }} />
        <SkelText cls="sc-body" width={220} />
        <SkelButton size="sm" width={64} />
      </div>
      <Grid min={300}>
        {Array.from({ length: 6 }, (_, i) => (
          <CardSkeleton key={i}>
            <div className="stack-sm">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}><SkelText cls="sc-card__title" width="55%" style={{ flex: 1 }} /><SkelBadge width={56} /></div>
              <SkelText cls="sc-body-sm" width="65%" />
              <SkelText cls="sc-body-sm" lines={2} last="45%" />
              <div style={{ display: "flex", gap: 6 }}><SkelBadge width={110} /><SkelBadge width={90} /></div>
            </div>
          </CardSkeleton>
        ))}
      </Grid>
    </PageSkeleton>
  );
}

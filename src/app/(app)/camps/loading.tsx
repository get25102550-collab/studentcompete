import { Bookmark } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/core";
import { Grid } from "@/components/ui/page";
import { ChipsSkeleton, CompetitionCardSkeleton, PageSkeleton, SearchBarSkeleton, SkelText } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <PageSkeleton title="ค่ายวิชาการ" description="ค่ายวิชาการสำหรับนักเรียนและนักศึกษา ข้อมูลมาจากผู้จัดอย่างเป็นทางการ ตรวจสอบรายละเอียดล่าสุดที่เว็บไซต์ผู้จัดก่อนสมัครเสมอ"
      actions={<LinkButton href="/camps?saved=1" icon={Bookmark} variant="outline">ค่ายที่บันทึกไว้</LinkButton>}>
      <SearchBarSkeleton />
      <ChipsSkeleton rows={[8, 4]} />
      <SkelText cls="sc-body-sm" width={90} />
      <Grid min={280}>{Array.from({ length: 8 }, (_, i) => <CompetitionCardSkeleton key={i} metaLines={4} actions />)}</Grid>
    </PageSkeleton>
  );
}

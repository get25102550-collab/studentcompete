import { thaiYear } from "@/lib/seo";
import { Lock, Trophy } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/core";
import { Grid } from "@/components/ui/page";
import { ChipsSkeleton, CompetitionCardSkeleton, PageSkeleton, SearchBarSkeleton, SkelText } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <PageSkeleton title="รวมค่ายวิชาการสำหรับนักเรียนและนักศึกษา" description={`ค่ายวิชาการปี ${thaiYear()} ที่เปิดรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย ข้อมูลมาจากผู้จัดอย่างเป็นทางการ ตรวจสอบรายละเอียดล่าสุดที่เว็บไซต์ผู้จัดก่อนสมัครเสมอ`}
      actions={<><LinkButton href="/explore" icon={Trophy} variant="ghost">ดูงานแข่งขัน</LinkButton><LinkButton href="/signup" icon={Lock} variant="outline">สมัครฟรีเพื่อบันทึกค่ายที่สนใจ</LinkButton></>}>
      <SearchBarSkeleton />
      <ChipsSkeleton rows={[8, 5]} />
      <SkelText cls="sc-body-sm" width={90} />
      <Grid min={280}>{Array.from({ length: 8 }, (_, i) => <CompetitionCardSkeleton key={i} metaLines={4} />)}</Grid>
    </PageSkeleton>
  );
}

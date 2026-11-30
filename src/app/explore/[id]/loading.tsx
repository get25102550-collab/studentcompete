import { LinkButton } from "@/components/ui/core";
import { CompetitionDetailSkeleton, SkelButton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <CompetitionDetailSkeleton actions={<><LinkButton href="/explore" variant="ghost">กลับไปที่รายการ</LinkButton><SkelButton width={190} /></>}
      cards={[{ title: "รายละเอียด", lines: 7 }, { title: "ทักษะที่ควรมี", lines: 3 }, { title: true, lines: 2 }]} />
  );
}

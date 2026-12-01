import { LinkButton } from "@/components/ui/core";
import { CompetitionDetailSkeleton, SkelButton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <CompetitionDetailSkeleton actions={<><LinkButton href="/explore/camps" variant="ghost">กลับไปที่รายการ</LinkButton><SkelButton width={190} /></>}
      cards={[{ title: "รายละเอียด", lines: 8 }, { title: true, lines: 2 }]} />
  );
}

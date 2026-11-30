import { CompetitionDetailSkeleton, SkelButton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <CompetitionDetailSkeleton actions={<><SkelButton size="md" width={110} /><SkelButton width={190} /></>}
      cards={[{ title: "รายละเอียด", lines: 7 }, { title: "คุณมีสิทธิ์สมัครหรือไม่", lines: 2 }, { title: "ความพร้อมของคุณ", lines: 4 }, { title: true, lines: 1 }]} />
  );
}

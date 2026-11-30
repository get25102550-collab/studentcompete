import { CardSkeleton, ListRowsSkeleton, PageSkeleton } from "@/components/ui/skeletons";
import { Grid } from "@/components/ui/page";

/** Fallback for signed-in pages without their own skeleton: same page box and header as the real page. */
export default function Loading() {
  return (
    <PageSkeleton title={280} description={1}>
      <Grid min={260}>
        {[0, 1, 2].map((i) => <CardSkeleton key={i} title subtitle><ListRowsSkeleton rows={2} divided={false} padding="0" /></CardSkeleton>)}
      </Grid>
    </PageSkeleton>
  );
}

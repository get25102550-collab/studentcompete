import { LinkTabs } from "@/components/ui/core";
import { TwoCol } from "@/components/ui/page";
import { PORTFOLIO_TABS } from "@/lib/data/portfolio";
import { CardSkeleton, ListRowsSkeleton, PageSkeleton, SkelButton, SkelText } from "@/components/ui/skeletons";

/** Portfolio sub-pages: real header and tabs, a list on the left and the add form on the right. */
export function PortfolioListSkeleton({ title, description, active, listTitle, formTitle, fields = 5 }: {
  title: string; description: string; active: string; listTitle?: string; formTitle: string; fields?: number;
}) {
  return (
    <PageSkeleton title={title} description={description}>
      <LinkTabs tabs={PORTFOLIO_TABS} active={active} />
      <TwoCol side={400}>
        <div className="stack">
          {listTitle ? (
            <CardSkeleton title={listTitle}><ListRowsSkeleton rows={4} trailing="badge" /></CardSkeleton>
          ) : [0, 1, 2].map((i) => <CardSkeleton key={i} title subtitle action="button"><SkelText cls="sc-body-sm" lines={2} last="55%" /></CardSkeleton>)}
        </div>
        <CardSkeleton title={formTitle}>
          {Array.from({ length: fields }, (_, i) => (
            <div key={i} className="sc-field">
              <SkelText cls="sc-field__label" width={[120, 90, 140, 100, 80][i % 5]} />
              <span className="sc-skel" style={{ display: "block", height: 40, borderRadius: "var(--radius-control)" }} />
            </div>
          ))}
          <div><SkelButton width={110} /></div>
        </CardSkeleton>
      </TwoCol>
    </PageSkeleton>
  );
}

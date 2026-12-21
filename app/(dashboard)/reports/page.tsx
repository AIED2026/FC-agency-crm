import { PageHeader } from "@/components/dashboard/page-header";
import { PendingSection } from "@/components/dashboard/pending-section";

export const metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <>
      <PageHeader title="Reports" />
      <PendingSection title="Agency-wide reporting is next">
        Project-wise and agency reports will be built once the reporting section of the specification is finalised.
        Project progress and 30-day ad performance are already on each project&apos;s Overview and Advertising tabs.
      </PendingSection>
    </>
  );
}

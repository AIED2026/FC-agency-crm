import { PageHeader } from "@/components/dashboard/page-header";
import { PendingSection } from "@/components/dashboard/pending-section";

export const metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <>
      <PageHeader title="Notifications" />
      <PendingSection title="In-app, email and WhatsApp notifications are next">
        The activity log already records every event that will drive notifications (assignments, deadline changes,
        comments and @mentions, reviews). Delivery rules and channels will follow the notifications section of the specification.
      </PendingSection>
    </>
  );
}

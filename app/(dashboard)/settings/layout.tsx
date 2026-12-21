import { Suspense } from "react";
import { PageHeader } from "@/components/dashboard/page-header";
import { SettingsNav, SettingsNavLinks } from "@/components/settings/settings-nav";

export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <>
      <PageHeader title="Settings" />
      <Suspense fallback={<SettingsNavLinks />}>
        <SettingsNav />
      </Suspense>
      {children}
    </>
  );
}

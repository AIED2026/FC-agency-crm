"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function ProjectTabs({ projectId, showAds, showSettings }: { projectId: string; showAds: boolean; showSettings: boolean }) {
  const pathname = usePathname();
  const base = `/projects/${projectId}`;
  const tabs = [
    { href: base, label: "Overview", exact: true },
    { href: `${base}/tasks`, label: "Tasks" },
    { href: `${base}/milestones`, label: "Milestones" },
    { href: `${base}/files`, label: "Files" },
    { href: `${base}/team`, label: "Team" },
    ...(showAds ? [{ href: `${base}/ads`, label: "Advertising" }] : []),
    { href: `${base}/activity`, label: "Activity" },
    ...(showSettings ? [{ href: `${base}/settings`, label: "Settings" }] : []),
  ];
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto border-b">
      {tabs.map((t) => {
        const active = "exact" in t && t.exact ? pathname === t.href : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={cn(
              "-mb-px shrink-0 border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground",
              active && "border-primary font-medium text-foreground",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

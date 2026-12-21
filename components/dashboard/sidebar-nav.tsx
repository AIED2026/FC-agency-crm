"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  Bell, BarChart3, Building2, FolderKanban, LayoutDashboard, ListChecks, Megaphone, Settings, Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/my-work", label: "My work", icon: ListChecks },
  { href: "/clients", label: "Clients", icon: Building2 },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/ads-manager", label: "Ads manager", icon: Megaphone },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/team", label: "Team", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

/** Links without active state: the prerendered fallback while the pathname streams in. */
export function NavLinks({ className, pathname, badges }: { className?: string; pathname?: string; badges?: Partial<Record<string, ReactNode>> }) {
  return (
    <nav className={cn("grid gap-0.5", className)}>
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = !!pathname && (pathname === href || pathname.startsWith(`${href}/`));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
              active && "bg-accent font-medium text-foreground",
            )}
          >
            <Icon className="size-4" />
            {label}
            {badges?.[href]}
          </Link>
        );
      })}
    </nav>
  );
}

export function SidebarNav({ className, badges }: { className?: string; badges?: Partial<Record<string, ReactNode>> }) {
  return <NavLinks className={className} pathname={usePathname()} badges={badges} />;
}

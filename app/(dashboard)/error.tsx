"use client";
import { Button } from "@/components/ui/button";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="py-16 text-center">
      <h2 className="text-lg font-semibold">Something went wrong</h2>
      <p className="mt-1 text-sm text-muted-foreground">{error.message || "An unexpected error occurred."}</p>
      <Button variant="outline" className="mt-4" onClick={reset}>Try again</Button>
    </div>
  );
}

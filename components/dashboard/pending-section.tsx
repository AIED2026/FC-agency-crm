import { Card, CardContent } from "@/components/ui/card";

/** Placeholder for modules whose specification has not been received yet. */
export function PendingSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="max-w-2xl">
      <CardContent className="p-6">
        <p className="font-medium">{title}</p>
        <div className="mt-1 text-sm text-muted-foreground">{children}</div>
      </CardContent>
    </Card>
  );
}

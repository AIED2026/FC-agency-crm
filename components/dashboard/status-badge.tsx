import { Badge } from "@/components/ui/badge";
import { humanize } from "@/lib/utilities/format";

type Tone = "neutral" | "blue" | "green" | "amber" | "red" | "violet";

const TONES: Record<string, Tone> = {
  // project / client
  planning: "violet", active: "blue", on_hold: "amber", paused: "amber", inactive: "neutral",
  // task
  todo: "neutral", in_progress: "blue", blocked: "red", internal_review: "violet", awaiting_approval: "amber",
  completed: "green", cancelled: "neutral",
  // milestone
  pending: "neutral", missed: "red",
  // priority
  low: "neutral", medium: "blue", high: "amber", urgent: "red",
  // integrations
  connected: "green", expired: "amber", disconnected: "neutral", error: "red", needs_reauthorization: "amber",
  // sync runs and reviews
  running: "blue", succeeded: "green", partial: "amber", failed: "red",
  approved: "green", rejected: "red", changes_requested: "amber",
};

export function StatusBadge({ value }: { value: string }) {
  return <Badge tone={TONES[value] ?? "neutral"}>{humanize(value)}</Badge>;
}

"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Live unread count. Starts from the server-rendered value, then recounts
 * whenever Realtime reports a change to the user's notifications.
 */
export function UnreadBadge({ userId, initial }: { userId: string; initial: number }) {
  const [count, setCount] = useState(initial);

  useEffect(() => {
    const supabase = createClient();
    const recount = async () => {
      const { count: c } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .is("read_at", null);
      if (c !== null) setCount(c);
    };
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, recount)
      .subscribe();
    const onFocus = () => void recount();
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  if (count <= 0) return null;
  return (
    <span className="ml-auto rounded-full bg-primary px-1.5 py-px text-[11px] font-semibold tabular-nums text-primary-foreground" aria-label={`${count} unread`}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

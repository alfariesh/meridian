const clock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

/** "just now", "4 min ago", or a clock time for anything older than an hour. */
export function timeAgo(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  return clock.format(then);
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "kudos" has no singular; friction and promise do. */
export function kindCount(kind: "kudos" | "friction" | "promise", count: number): string {
  if (kind === "kudos") return `${count} kudos`;
  if (kind === "friction") return plural(count, "friction signal");
  return plural(count, "promise");
}

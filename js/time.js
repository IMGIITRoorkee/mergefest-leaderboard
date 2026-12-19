export function formatEndCountdown(end, now) {
  if (end <= now) return "";
  if (end - now < 60000) return "Ends in less than a minute";

  const totalMinutes = Math.floor((end - now) / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;

  const label = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"}`;

  return days >= 1
    ? `Ends in ${label(days, "day")}, ${label(hours, "hour")}`
    : `Ends in ${label(hours, "hour")}, ${label(minutes, "minute")}`;
}

export function formatDateTime(ms) {
  const time = new Date(ms).getTime();
  if (!Number.isFinite(time)) return "";
  return new Date(time).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatUpdated(generatedAt, now = Date.now()) {
  const then = new Date(generatedAt).getTime();
  const current = new Date(now).getTime();
  if (!Number.isFinite(then) || !Number.isFinite(current)) return "";

  const minutes = Math.floor(Math.max(0, current - then) / 60_000);
  if (minutes < 1) return "Updated just now";
  if (minutes < 60) return `Updated ${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Updated ${hours} ${hours === 1 ? "hour" : "hours"} ago`;

  return `Updated ${formatDateTime(then)}`;
}

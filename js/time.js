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

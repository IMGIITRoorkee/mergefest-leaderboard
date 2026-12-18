export function phaseTitle(phase) {
  const labels = {
    before: "Starts soon",
    live: "Live",
    over: "Final standings",
  };
  return `${labels[phase]} · Leaderboard`;
}

export function sprintTotals({ contributors, events = [] }) {
  const totals = { merged: 0, points: 0, scorers: 0, easy: 0, medium: 0, hard: 0 };

  for (const { type, tier } of events) {
    if (type !== "merged") continue;
    totals.merged++;
    if (tier === "easy" || tier === "medium" || tier === "hard") totals[tier]++;
  }

  for (const person of contributors) {
    const points = Number(person.points) || 0;
    totals.points += points;
    if (points > 0) totals.scorers++;
  }

  return totals;
}

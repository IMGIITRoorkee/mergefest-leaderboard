import { awaitingFinal } from "./data.js";

export function phaseLabel(phase, source = { mock: false }, snapshot) {
  if (phase === "before") return "Starts soon";
  if (phase === "live") return "Live";
  return awaitingFinal(source, phase, snapshot) ? "Provisional standings" : "Final standings";
}

export function phaseTitle(phase, source, snapshot) {
  return `${phaseLabel(phase, source, snapshot)} · Leaderboard`;
}

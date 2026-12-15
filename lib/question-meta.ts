type QuestionMode = "normal" | "strict" | "out" | null;

export function questionTitle(question: string, winnerName: string | null) {
  if (!winnerName) return `Jev says: ${question}`;
  return `${question}${question.endsWith("?") ? " " : "? "}Jev picks ${winnerName}`;
}

export function questionDescription(
  winnerName: string | null,
  winnerPercent: string | null,
  mode: QuestionMode,
  runnerUpNames: string[] = [],
) {
  if (!winnerName) {
    return "Jev’s answer to a question people ask a lot, scored across 100 famous US politicians. Jev’s opinion, not fact.";
  }

  return [
    mode === "out" ? `Jev’s pick: ${winnerName}, on the public record.` : `Jev’s pick: ${winnerName}, ${winnerPercent} sure.`,
    runnerUpNames.length > 0
      ? `Then ${runnerUpNames.slice(0, 2).join(" and ")}${runnerUpNames.length > 2 ? `, plus ${runnerUpNames.length - 2} more` : ""}.`
      : "",
    "A silly free game: Jev scored all 100 US politicians. Its opinion, not fact.",
  ]
    .filter(Boolean)
    .join(" ");
}

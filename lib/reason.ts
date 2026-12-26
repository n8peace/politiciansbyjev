import type { Kind, Mode } from "@/lib/verdict";

type Winner = {
  id: string;
  name: string;
  party: "R" | "D" | "I" | "Other" | "None";
  role: string;
  era: "current" | "historic";
};

const officeMatches = [
  { question: /\bvice presidents?\b/, role: (role: string) => /\bVice President\b/i.test(role) },
  {
    question: /\bpresidents?\b/,
    role: (role: string) => /\bPresident\b/i.test(role) && !/\bVice President\b/i.test(role),
  },
  { question: /\bsenat(?:e|ors?)\b/, role: (role: string) => /\bSenat(?:e|or)\b/i.test(role) },
  {
    question: /\b(?:representatives?|congress(?:person|man|woman|ional)?)\b/,
    role: (role: string) => /\bRepresentative\b/i.test(role),
  },
  { question: /\bgovernors?\b/, role: (role: string) => /\bGovernor\b/i.test(role) },
  { question: /\bmayors?\b/, role: (role: string) => /\bMayor\b/i.test(role) },
  { question: /\b(?:supreme court|justices?)\b/, role: (role: string) => /\bJustice\b/i.test(role) },
  { question: /\bsecretar(?:y|ies)\b/, role: (role: string) => /\bSecretary\b/i.test(role) },
  { question: /\battorneys? general\b/, role: (role: string) => /\bAttorney General\b/i.test(role) },
  { question: /\bspeakers?\b/, role: (role: string) => /\bSpeaker\b/i.test(role) },
  { question: /\bdirectors?\b/, role: (role: string) => /\bDirector\b/i.test(role) },
];

function matchingFact(question: string, winner: Winner) {
  for (const match of officeMatches) {
    if (match.question.test(question) && match.role(winner.role)) return winner.role;
  }

  const party =
    winner.party === "D"
      ? { question: /\b(?:democrats?|democratic)\b/, label: "Democrat" }
      : winner.party === "R"
        ? { question: /\b(?:republicans?|gop)\b/, label: "Republican" }
        : winner.party === "I"
          ? { question: /\bindependents?\b/, label: "independent" }
          : null;
  if (party?.question.test(question)) return party.label;

  if (winner.era === "current" && /\b(?:current|today|modern)\b/.test(question)) return "current politician";
  if (winner.era === "historic" && /\b(?:historic|historical|past)\b/.test(question)) return "historic politician";
  return null;
}

export function reasonForWinner(
  question: string,
  winner: Winner | null | undefined,
  scores: Record<string, number>,
  mode: Mode,
  kind: Kind,
) {
  if (!winner || mode !== "normal" || (kind !== "opinion" && kind !== "fact")) return null;
  const score = scores[winner.id];
  if (!Number.isFinite(score) || Object.values(scores).some((other) => other > score)) return null;

  const fact = matchingFact(question.trim().toLowerCase(), winner);
  const subject = fact ? `this ${fact}` : winner.name;
  const next = Math.max(
    ...Object.entries(scores)
      .filter(([id, other]) => id !== winner.id && Number.isFinite(other))
      .map(([, other]) => other),
  );
  if (!Number.isFinite(next)) return `Why: Jev gave ${subject} its top score.`;
  if (next === score) return `Why: ${subject[0].toUpperCase()}${subject.slice(1)} tied for Jev’s top score.`;

  const margin = Math.round((score - next) * 100);
  const lead = margin < 1 ? "less than 1 point" : `${margin} ${margin === 1 ? "point" : "points"}`;
  return `Why: Jev scored ${subject} ${lead} above the next closest politician.`;
}

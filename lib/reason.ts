import type { Kind, Mode } from "@/lib/verdict";

type Winner = {
  id: string;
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
  return fact ? `Why: This ${fact} got Jev’s top score.` : null;
}

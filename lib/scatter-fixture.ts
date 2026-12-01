// A free, deterministic answer for reviewing the scatter in development.
// The scores are intentionally opinionated, but they only use people in the
// real roster and never go through Jev or the answer cache.
export const SCATTER_FIXTURE_QUESTION = "Who was America’s best president?";

const presidentScores: Record<string, number> = {
  "abraham-lincoln": 0.96,
  "george-washington": 0.93,
  "franklin-d-roosevelt": 0.89,
  "theodore-roosevelt": 0.84,
  "dwight-eisenhower": 0.8,
  "thomas-jefferson": 0.76,
  "harry-truman": 0.74,
  "john-f-kennedy": 0.72,
  "ronald-reagan": 0.69,
  "barack-obama": 0.67,
  "ulysses-s-grant": 0.6,
  "lyndon-b-johnson": 0.57,
  "george-h-w-bush": 0.52,
  "bill-clinton": 0.5,
  "john-adams": 0.47,
  "jimmy-carter": 0.45,
  "joe-biden": 0.4,
  "george-w-bush": 0.37,
  "andrew-jackson": 0.32,
  "donald-trump": 0.28,
  "richard-nixon": 0.21,
};

function smallScore(id: string, era: "current" | "historic") {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (era === "historic" ? 0.16 : 0.05) + ((hash >>> 0) % 1300) / 10000;
}

export function scatterFixture(roster: { id: string; era: "current" | "historic" }[]) {
  return {
    question: SCATTER_FIXTURE_QUESTION,
    mode: "normal" as const,
    scores: Object.fromEntries(
      roster.map((politician) => [
        politician.id,
        presidentScores[politician.id] ?? smallScore(politician.id, politician.era),
      ]),
    ),
  };
}

export function isScatterFixture(
  value: string | string[] | undefined,
  environment = process.env.NODE_ENV,
  scriptedPreview = process.env.SCATTER_FIXTURE === "1",
) {
  const flag = Array.isArray(value) ? value[0] : value;
  return flag === "1" && (environment !== "production" || scriptedPreview);
}

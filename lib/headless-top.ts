const MAX_PICKS = 100;

/** Optionally trim an answered API response while keeping the default shape intact. */
export function compactHeadless<T extends { status: string; picks?: unknown[] }>(verdict: T, rawTop: string | null): T {
  if (verdict.status !== "answered" || !verdict.picks || !rawTop || !/^\d+$/.test(rawTop)) return verdict;
  const top = Number(rawTop);
  if (top < 1 || top > MAX_PICKS) return verdict;
  return { ...verdict, picks: verdict.picks.slice(0, top) };
}

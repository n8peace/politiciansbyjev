import type { Metadata } from "next";
import Pile, { type Example } from "@/app/components/Pile";
import { getAnswer, MAX_LEN } from "@/lib/answer";
import { politicians, faceSrc, faceSmallSrc } from "@/lib/politicians";
import { askUrl, questionBySlug, questionPath, slugFor } from "@/lib/site";
import { isScatterFixture, scatterFixture } from "@/lib/scatter-fixture";
import { pct, verdictFor } from "@/lib/verdict";

const EXAMPLE_QUESTION = "Best president ever";
const SCATTER_FIXTURE = scatterFixture(politicians);

type Props = { searchParams: Promise<{ q?: string | string[]; fixture?: string | string[] }> };

// A shared link (?q=...) unfurls with that question's verdict card, a title
// that names the answer, and a description with the runners-up. The question
// text only shows when Jev actually answered it.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  if (isScatterFixture(params.fixture)) return { robots: { index: false, follow: false } };
  const raw = params.q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, MAX_LEN);
  if (!q) return {};

  const a = await getAnswer(q).catch(() => null);
  const answered = a && !("blocked" in a) ? a : null;
  const v = answered ? verdictFor(answered.scores, answered.mode) : null;
  const name = (id: string) => politicians.find((p) => p.id === id)!.name;
  const image = `/og?q=${encodeURIComponent(q)}`;
  // A popular question's canonical is its own page, so search engines list one URL per question.
  const known = questionBySlug(slugFor(q));
  const url = known ? questionPath(known) : askUrl(q);

  if (!answered || !v) {
    // Refusals and empty answers share the generic card and stay out of search.
    return { robots: { index: false, follow: true }, openGraph: { images: image }, twitter: { images: image } };
  }

  const top = name(v.ids[0]);
  const sure = answered.mode !== "out";
  const title = `Jev says ${top}: “${q}”`;
  const runners = v.ids.slice(1, 3).map(name);
  const description = [
    sure ? `${pct(answered.scores[v.ids[0]])} sure.` : "On the public record.",
    runners.length ? `Then ${runners.join(" and ")}${v.ids.length > 3 ? `, plus ${v.ids.length - 3} more` : ""}.` : "",
    "Jev scored all 100. Its opinion, not fact. Blame Jev.",
  ]
    .filter(Boolean)
    .join(" ");
  const alt = `Jev! “${q}” Jev picks ${top}${sure ? `, ${pct(answered.scores[v.ids[0]])} sure` : ""}.`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      siteName: "Jev!",
      type: "website",
      locale: "en_US",
      url,
      title,
      description,
      images: [{ url: image, width: 1200, height: 630, alt }],
    },
    twitter: { card: "summary_large_image", title, description, images: [{ url: image, alt }] },
  };
}

export default async function Home({ searchParams }: Props) {
  const params = await searchParams;
  const fixture = isScatterFixture(params.fixture) ? SCATTER_FIXTURE : null;
  const raw = params.q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, MAX_LEN) ?? "";
  const faces = politicians.map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role,
    party: p.party,
    era: p.era,
    img: faceSmallSrc(p.id),
    big: faceSrc(p.id),
  }));
  // The first screen shows a real, cached answer (one Jev call a day at most).
  // If Jev can't answer right now, the page simply shows no example.
  let example: Example | null = null;
  if (!q) {
    const a = await getAnswer(EXAMPLE_QUESTION).catch(() => null);
    if (a && !("blocked" in a) && a.mode === "normal" && verdictFor(a.scores, a.mode)) {
      example = { question: EXAMPLE_QUESTION, scores: a.scores, mode: a.mode };
    }
  }
  return (
    <Pile
      faces={faces}
      initialQuestion={fixture?.question ?? q}
      initialAnswer={fixture ? { scores: fixture.scores, mode: fixture.mode } : null}
      example={fixture ? null : example}
    />
  );
}

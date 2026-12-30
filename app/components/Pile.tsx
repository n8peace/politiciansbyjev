"use client";

import Matter from "matter-js";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { track } from "@vercel/analytics";
import { currentRef } from "@/lib/ref";
import FooterLink from "@/app/components/FooterLink";
import Share from "@/app/components/Share";
import { EXAMPLES, at } from "@/lib/site";
import { reasonForWinner } from "@/lib/reason";
import { LIKELY, pct, verdictFor, type Kind, type Mode, type Verdict } from "@/lib/verdict";
import { canScatter, placeScatterLabels, scatter, type Party } from "@/lib/scatter";

export type Face = {
  id: string;
  name: string;
  role: string;
  party: Party;
  era: "current" | "historic";
  img: string;
  big: string;
};


type Pos = { x: number; y: number; a: number; s: number };
type Status = "idle" | "asking" | "done" | "blocked" | "error";

// Size faces so the settled pile fills about 30% of the screen.
function radiusFor(width: number, height: number) {
  const r = Math.sqrt((width * height * 0.3) / (100 * 3.6));
  return Math.round(Math.min(32, Math.max(14, r)));
}

// Sizes for faces that float out of the pile. The top pick is the hero; the
// named runners-up fill exactly one row of the card at the current width.
function sizes(narrow: boolean, width: number) {
  // Card inner width is the column (max 768) minus 52px of padding; each
  // named face takes 76px plus a 12px gap.
  const fit = Math.floor((Math.min(width, 768) - 52) / 88);
  return {
    hero: narrow ? 96 : 136,
    named: Math.max(3, Math.min(7, fit)),
    other: narrow ? 48 : 56,
  };
}

type Hover = { id: string; x: number; y: number; below: boolean };
// Where a name tag goes: centered over the face, kept on screen.
const anchor = (id: string, el: Element): Hover => {
  const b = el.getBoundingClientRect();
  const half = Math.min(160, (window.innerWidth - 32) / 2);
  const x = Math.min(Math.max(b.left + b.width / 2, 16 + half), window.innerWidth - 16 - half);
  const below = b.top < 72;
  return { id, x, y: below ? b.bottom + 8 : b.top - 8, below };
};

// One ask, counted. See the Source note in the component.
const counted = (source: string, result: string) => {
  track("Ask", { source, result });
  const ref = currentRef();
  if (ref) track("Ref ask", { ref, result });
};

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// A real, cached answer shown on the empty first screen, so a visitor sees
// the payoff before typing. Never made up: the page passes Jev's actual answer.
export type Example = { question: string; scores: Record<string, number>; mode: Mode };

export default function Pile({
  faces,
  initialQuestion = "",
  initialAnswer = null,
  example = null,
}: {
  faces: Face[];
  initialQuestion?: string;
  initialAnswer?: { scores: Record<string, number>; mode: Mode } | null;
  example?: Example | null;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const faceEls = useRef(new Map<string, HTMLDivElement>());
  const slotEls = useRef(new Map<string, HTMLDivElement>());
  const bodies = useRef(new Map<string, Matter.Body>());
  const pos = useRef(new Map<string, Pos>());
  // Faces headed out of the pile, and when each one leaves (best first).
  const lifted = useRef(new Map<string, number>());
  const launched = useRef(new Set<string>());
  // How much each pile face has "sunk" (0 = full color, 1 = gray), by score.
  const sink = useRef(new Map<string, number>());
  // Faces standing in the scatter chart under an answer.
  const weigh = useRef(new Set<string>());
  // `scroll` marks a touch on the pile while there's an answer to scroll: it
  // scrolls the answer instead of dragging, and a tap still makes the face hop.
  const drag = useRef<{
    id: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    t: number;
    moved: number;
    scroll: boolean;
  } | null>(null);
  const engine = useRef<Matter.Engine | null>(null);
  const reduced = useRef(false);

  const [r, setR] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const [width, setWidth] = useState(1024);
  const [chartW, setChartW] = useState(0);
  const [question, setQuestion] = useState(initialQuestion);
  const [asked, setAsked] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [mode, setMode] = useState<Mode>("normal");
  const [kind, setKind] = useState<Kind>("opinion");
  const [scores, setScores] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [hover, setHover] = useState<Hover | null>(null);
  const [showAll, setShowAll] = useState(false);
  // Phones keep the runners-up folded so the gray pile stays in view.
  const [othersOpen, setOthersOpen] = useState(true);
  const [focusIdx, setFocusIdx] = useState(0);

  const byId = useMemo(() => new Map(faces.map((f) => [f.id, f])), [faces]);
  const parties = useMemo(() => Object.fromEntries(faces.map((f) => [f.id, f.party])), [faces]);
  const exampleVerdict = useMemo(() => (example ? verdictFor(example.scores, example.mode) : null), [example]);
  // The example's faces start in its card, not in the pile, so no one shows twice.
  const exampleIds = useMemo(() => (exampleVerdict ? exampleVerdict.ids.slice(0, 1) : []), [exampleVerdict]);
  const parkedIds = useRef(exampleIds);
  const openedWithQuestion = useRef(Boolean(initialQuestion));
  // Faces placed straight into their slot (no flight), e.g. the example on load.
  const snap = useRef(new Set<string>());
  const [ready, setReady] = useState(false);
  // The pile fades in once, as a whole, when most photos are in. On a slow
  // link it holds a little longer (up to 2s) rather than show a half-empty
  // pile that then fills in face by face.
  const [pileShown, setPileShown] = useState(false);
  const loadedCount = useRef(0);
  const faceLoaded = useCallback((el: HTMLElement | null | undefined) => {
    if (!el?.classList.contains("face-pending")) return;
    el.classList.remove("face-pending");
    if (++loadedCount.current >= 80) setPileShown(true);
  }, []);
  useEffect(() => {
    if (!r) return;
    const soon = setTimeout(() => loadedCount.current >= 50 && setPileShown(true), 800);
    const late = setTimeout(() => setPileShown(true), 2000);
    return () => {
      clearTimeout(soon);
      clearTimeout(late);
    };
  }, [r]);
  const byIdRef = useRef(byId);
  const answered = status !== "idle";

  // Face size is fixed per session, picked from the screen size.
  useLayoutEffect(() => {
    const el = stage.current!;
    reduced.current = prefersReducedMotion();
    setR(radiusFor(el.clientWidth, el.clientHeight));
    setNarrow(el.clientWidth < 640);
    setWidth(el.clientWidth);
    setOthersOpen(el.clientWidth >= 640);
    const onResize = () => {
      setWidth(el.clientWidth);
      setNarrow(el.clientWidth < 640);
    };

    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Physics: one engine, walls on three sides, faces dropped in from just
  // above the screen. With reduced motion the pile is settled before it shows.
  useEffect(() => {
    const el = stage.current!;
    if (!r) return;
    const all = bodies.current;
    const e = Matter.Engine.create({ gravity: { x: 0, y: 1.6 }, enableSleeping: true });
    engine.current = e;

    const opts = { isStatic: true };
    const floor = Matter.Bodies.rectangle(0, 0, 20000, 100, opts);
    const left = Matter.Bodies.rectangle(0, 0, 100, 20000, opts);
    const right = Matter.Bodies.rectangle(0, 0, 100, 20000, opts);
    const h = el.clientHeight;
    const placeWalls = () => {
      const w = el.clientWidth;
      Matter.Body.setPosition(floor, { x: w / 2, y: h + 50 });
      Matter.Body.setPosition(left, { x: -50, y: h - 10000 });
      Matter.Body.setPosition(right, { x: w + 50, y: h - 10000 });
    };
    placeWalls();
    Matter.Composite.add(e.world, [floor, left, right]);

    const w = el.clientWidth;
    faces.forEach((f) => {
      const b = Matter.Bodies.circle(r + Math.random() * (w - 2 * r), -r - Math.random() * h * 0.5, r, {
        restitution: 0,
        friction: 0.8,
        frictionAir: 0.02,
        density: 0.002,
        sleepThreshold: 30,
      });
      bodies.current.set(f.id, b);
      pos.current.set(f.id, { x: b.position.x, y: b.position.y, a: 0, s: 1 });
    });
    // Park the example's faces in its card before the pile settles, so the
    // pile has no gaps and nobody appears twice.
    const parked = new Set(openedWithQuestion.current ? [] : parkedIds.current);
    for (const id of parked) {
      launched.current.add(id);
      lifted.current.set(id, 0);
      snap.current.add(id);
    }
    Matter.Composite.add(e.world, [...bodies.current.entries()].filter(([id]) => !parked.has(id)).map(([, b]) => b));

    // Fixed physics step. Matter's integrator jitters when the step size
    // changes frame to frame (e.g. 120Hz phones), so bank time and step
    // exactly 1/60s at a time.
    const STEP = 1000 / 60;
    // Settle the pile before the first frame, so the first thing anyone sees
    // is real faces at rest, not a shower of dots over the headline.
    const settle = 420;
    for (let i = 0; i < settle; i++) Matter.Engine.update(e, STEP);

    const written = new Map<string, string>();
    let raf = 0;
    let last = performance.now();
    let bank = 0;
    const tick = (now: number) => {
      const dt = Math.min(now - last, 100);
      last = now;
      bank += dt;

      // Launch faces whose turn has come: they leave the physics world.
      for (const [id, at] of lifted.current) {
        if (now >= at && !launched.current.has(id)) {
          launched.current.add(id);
          Matter.Composite.remove(e.world, bodies.current.get(id)!);
          // The example card's printed photo steps aside for the real face.
          const still = document.querySelector<HTMLElement>(`[data-still="${id}"]`);
          if (still) still.style.opacity = "0";
          const node = faceEls.current.get(id);
          if (node) {
            node.style.opacity = "1";
            const img = node.querySelector("img");
            const big = byIdRef.current.get(id)?.big;
            if (img && big && !weigh.current.has(id) && !img.src.endsWith(big)) img.src = big;
            // Reduced motion: the face appears in place instead of flying.
            if (reduced.current) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
          }
        }
      }

      while (bank >= STEP) {
        const d = drag.current;
        if (d && !d.scroll) {
          // Pull the held face toward the pointer by velocity, so it still
          // shoves the faces it runs into.
          const b = bodies.current.get(d.id)!;
          Matter.Body.setVelocity(b, { x: (d.x - b.position.x) * 0.35, y: (d.y - b.position.y) * 0.35 });
        }
        Matter.Engine.update(e, STEP);
        bank -= STEP;
      }

      const kFly = reduced.current ? 1 : 1 - Math.pow(1 - 0.22, dt / 16.7);
      const kPile = 1 - Math.pow(1 - 0.2, dt / 16.7);
      const box = el.getBoundingClientRect();
      const view = scroller.current?.getBoundingClientRect();
      for (const f of faces) {
        const p = pos.current.get(f.id)!;
        const node = faceEls.current.get(f.id);
        const out = launched.current.has(f.id);
        let hidden = false;
        if (out) {
          const slot = slotEls.current.get(f.id);
          if (slot) {
            const s = slot.getBoundingClientRect();
            const k = snap.current.has(f.id) ? 1 : kFly;
            p.x += (s.left - box.left + s.width / 2 - p.x) * k;
            p.y += (s.top - box.top + s.height / 2 - p.y) * k;
            p.a += (0 - p.a) * k;
            p.s += (s.width / (2 * r) - p.s) * k;
            // A picked face scrolled out of the results stays hidden.
            if (view && (s.bottom < view.top || s.top > view.bottom)) hidden = true;
          }
        } else {
          const b = bodies.current.get(f.id)!;
          p.x = b.position.x;
          p.y = b.position.y;
          p.a = b.angle;
          p.s += (1 - p.s) * kPile;
        }
        if (node) {
          // Real size, not a scale transform, so a floated-up face stays sharp.
          const size = Math.round(2 * r * p.s * 2) / 2;
          node.style.transform = `translate(${p.x - size / 2}px, ${p.y - size / 2}px) rotate(${p.a}rad)`;
          // Faces in the chart behave like the pile: gray when they missed,
          // and a tap or hover shows their score.
          const floated = out && !weigh.current.has(f.id);
          const g = floated ? 0 : (sink.current.get(f.id) ?? 0);
          // Only touch layout and paint properties when they change.
          const focused = node === document.activeElement;
          const next = `${size}|${out}|${floated}|${hidden}|${g}|${focused}`;
          if (written.get(f.id) !== next) {
            written.set(f.id, next);
            node.style.width = node.style.height = `${size}px`;
            node.style.zIndex = out ? "35" : focused ? "12" : "10";
            // A floated face sits over its card; taps go through to the card.
            node.style.pointerEvents = floated ? "none" : "";
            node.style.visibility = hidden ? "hidden" : "visible";
            node.style.filter = g ? `grayscale(${g}) contrast(${1 - g * 0.15})` : "";
            if (!floated) node.style.opacity = String(1 - g * 0.4);
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // Tell the lift effect the engine exists (the example floats up on load).
    requestAnimationFrame(() => setReady(true));

    // Only a width change moves the walls. Height changes on phones come from
    // the keyboard or the address bar, and shouldn't make the pile jump.
    let lastWidth = el.clientWidth;
    const onResize = () => {
      if (Math.abs(el.clientWidth - lastWidth) < 40) return;
      lastWidth = el.clientWidth;
      placeWalls();
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      Matter.Engine.clear(e);
      all.clear();
    };
  }, [faces, r]);

  // Only faces with a slot float up to the card; the other picks stay below, in color.
  const showExample = status === "idle" && exampleIds.length > 0;
  const picks = useMemo(() => (showExample ? exampleIds : (verdict?.ids ?? [])), [showExample, exampleIds, verdict]);
  const floatIds = useMemo(
    () => (showExample ? picks : picks.slice(0, 1 + (othersOpen ? sizes(narrow, width).named : 0))),
    [showExample, picks, othersOpen, narrow, width],
  );

  // Score runs upward; recorded party affiliation runs left to right.
  const chart = useMemo(() => {
    if (status !== "done" || !chartW || !canScatter(scores, mode)) return null;
    const height = narrow ? 330 : 360;
    const size = narrow ? 13 : 18;
    const faceSize = narrow ? 30 : 38;
    const dots = scatter(scores, parties, { width: chartW, height, size });
    const picked = new Set(picks);
    const featured = new Set(picks.slice(0, 3));
    const circles = dots.map((dot) => ({
      ...dot,
      radius: featured.has(dot.id) ? faceSize / 2 + 3 : picked.has(dot.id) ? size / 2 + 2 : size / 2,
    }));
    const labels = placeScatterLabels(
      circles,
      picks.slice(0, 3).map((id) => ({ id, text: byId.get(id)!.name, fontSize: narrow ? 9 : 11 })),
      { width: chartW, height, overflow: { top: 12, right: 16, bottom: 16, left: 44 } },
    );
    return { height, size, dots, labels };
  }, [status, chartW, scores, mode, narrow, parties, picks, byId]);
  const chartEl = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = chartEl.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setChartW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [status, verdict]);

  // Float the picks out of the pile one at a time, best first, pour the rest
  // into the chart, and let the misses sink: they fade toward gray.
  useLayoutEffect(() => {
    const e = engine.current;
    if (!e) return;
    const next = floatIds;
    // Once anything changes, faces fly normally (only the first load snaps).
    if (status !== "idle") snap.current.clear();
    const picked = new Set(picks);
    const floating = new Set(next);
    // Low scores first, so the field fills upward.
    const pour = chart
      ? [...chart.dots].sort((a, b) => b.y - a.y || a.x - b.x).map((dot) => dot.id).filter((id) => !floating.has(id))
      : [];
    weigh.current = new Set(pour);
    const keep = new Set([...next, ...pour]);
    for (const id of launched.current) {
      if (keep.has(id)) continue;
      const b = bodies.current.get(id)!;
      const p = pos.current.get(id)!;
      Matter.Body.setPosition(b, { x: p.x, y: p.y });
      Matter.Body.setVelocity(b, { x: 0, y: 0 });
      Matter.Sleeping.set(b, false);
      Matter.Composite.add(e.world, b);
      launched.current.delete(id);
    }
    const now = performance.now();
    const gap = reduced.current ? 0 : Math.min(40, 280 / Math.max(next.length, 1));
    const map = new Map<string, number>();
    next.forEach((id, i) => map.set(id, launched.current.has(id) ? 0 : now + (i === 0 ? 0 : 80 + i * gap)));
    // Finish the pour early enough for every face to settle within 1.5s.
    const drip = reduced.current ? 0 : 300 / Math.max(pour.length, 1);
    pour.forEach((id, i) => map.set(id, launched.current.has(id) ? 0 : now + 300 + i * drip));
    lifted.current = map;

    // Removing picked faces can keep the pile shifting for several seconds.
    // Freeze untouched bodies once the result appears; direct interaction can
    // still wake an individual face through the handlers below.
    if (status !== "idle" && status !== "asking") {
      for (const [id, b] of bodies.current) {
        if (!launched.current.has(id)) Matter.Sleeping.set(b, true);
      }
    }

    sink.current.clear();
    if (status === "done" && (verdict || chart)) {
      for (const f of faces) {
        if (picked.has(f.id)) continue;
        const s = scores[f.id];
        // Every miss goes gray; how far it missed only changes how far it fades.
        const miss = s === undefined ? 1 : Math.min(1, Math.max(0, 1 - s / LIKELY));
        sink.current.set(f.id, 0.85 + 0.15 * miss);
      }
    }
  }, [floatIds, picks, chart, verdict, status, scores, faces, r, ready]);

  // Tapping a face in the pile makes it hop.
  const hop = useCallback((id: string) => {
    if (launched.current.has(id)) return;
    const b = bodies.current.get(id);
    if (!b) return;
    Matter.Sleeping.set(b, false);
    Matter.Body.setVelocity(b, { x: (Math.random() - 0.5) * 3, y: -9 });
    Matter.Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.2);
  }, []);

  const local = (e: React.PointerEvent) => {
    const box = stage.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  // Grab a face: drag it around, fling it on release, or tap it to hop.
  const grab = useCallback((e: React.PointerEvent<HTMLDivElement>, id: string) => {
    setHover(anchor(id, e.currentTarget));
    if (launched.current.has(id)) return;
    const b = bodies.current.get(id);
    if (!b) return;
    const col = scroller.current;
    const scroll = e.pointerType === "touch" && !!col && col.scrollHeight > col.clientHeight + 4;
    if (!scroll) e.currentTarget.setPointerCapture(e.pointerId);
    Matter.Sleeping.set(b, false);
    const { x, y } = local(e);
    drag.current = { id, x, y, vx: 0, vy: 0, t: performance.now(), moved: 0, scroll };
  }, []);

  const moveDrag = useCallback((e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const { x, y } = local(e);
    const now = performance.now();
    const dt = Math.max(now - d.t, 1);
    // Smoothed pointer speed in px per physics step, used for the throw.
    d.vx = d.vx * 0.5 + ((x - d.x) / dt) * (1000 / 60) * 0.5;
    d.vy = d.vy * 0.5 + ((y - d.y) / dt) * (1000 / 60) * 0.5;
    d.moved += Math.hypot(x - d.x, y - d.y);
    d.x = x;
    d.y = y;
    d.t = now;
  }, []);

  const release = useCallback(() => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (d.moved < 6 || d.scroll) {
      if (d.scroll && d.moved >= 6) return;
      hop(d.id);
      return;
    }
    const b = bodies.current.get(d.id)!;
    const clamp = (v: number) => Math.max(-28, Math.min(28, v));
    Matter.Body.setVelocity(b, { x: clamp(d.vx), y: clamp(d.vy) });
  }, [hop]);

  // Desktop: sweeping the mouse through the pile pushes faces aside.
  const lastMouse = useRef<{ x: number; y: number } | null>(null);
  const nudge = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType !== "mouse" || drag.current || reduced.current) return;
      const { x, y } = local(e);
      const prev = lastMouse.current;
      lastMouse.current = { x, y };
      if (!prev) return;
      const mx = x - prev.x;
      const my = y - prev.y;
      const speed = Math.hypot(mx, my);
      if (speed < 2) return;
      const reach = r * 1.6;
      for (const [id, b] of bodies.current) {
        if (launched.current.has(id)) continue;
        const dx = b.position.x - x;
        const dy = b.position.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist > reach) continue;
        const push = Math.min(speed, 30) * 0.12 * (1 - dist / reach);
        Matter.Sleeping.set(b, false);
        Matter.Body.setVelocity(b, {
          x: b.velocity.x + (mx / speed) * push + (dx / (dist || 1)) * push * 0.5,
          y: b.velocity.y + (my / speed) * push + (dy / (dist || 1)) * push * 0.5 - push * 0.3,
        });
      }
    },
    [r],
  );

  const inputEl = useRef<HTMLInputElement>(null);
  const resultHead = useRef<HTMLDivElement>(null);
  const focusResult = useRef(false);

  // Each question gets its own history entry, so Back steps to the last one.
  // The results column scrolls, but the pile sits on top of it at the edges.
  // Wheel and swipe gestures that start outside the column still scroll it,
  // unless they're dragging a face.
  const scrollFromAnywhere = (e: React.WheelEvent) => {
    const col = scroller.current;
    if (col && !col.contains(e.target as Node)) col.scrollBy({ top: e.deltaY });
  };
  const lastTouchY = useRef<number | null>(null);
  const touchScroll = (e: React.TouchEvent) => {
    const col = scroller.current;
    const y = e.touches[0]?.clientY;
    const dragging = drag.current && !drag.current.scroll;
    if (!col || y === undefined || col.contains(e.target as Node) || dragging) {
      lastTouchY.current = null;
      return;
    }
    if (e.type === "touchmove" && lastTouchY.current !== null) col.scrollBy({ top: lastTouchY.current - y });
    lastTouchY.current = y;
  };

  // Where an ask came from, for the "Ask" count (Jev's north star). The
  // question text itself is never sent. Asks from a ?ref= link are also
  // counted as "Ref ask", by tag.
  type Source = "typed" | "example" | "link" | "back" | "retry" | "fixture";

  type Preset = { scores: Record<string, number>; mode: Mode };

  const ask = useCallback(async (
    q: string,
    history: "push" | "replace" | "none" = "push",
    source: Source = "typed",
    // The example card already holds Jev's answer; opening it shows exactly
    // that, with no second request that could come back a point different.
    preset?: Preset,
  ) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    setAsked(trimmed);
    setStatus("asking");
    setError("");
    setVerdict(null);
    if (matchMedia("(pointer: coarse)").matches) inputEl.current?.blur();
    setShowAll(false);
    setOthersOpen(stage.current ? stage.current.clientWidth >= 640 : true);
    setHover(null);
    if (history !== "none") {
      const url = new URL(window.location.href);
      url.searchParams.set("q", trimmed);
      if (history === "push" && url.href !== window.location.href) window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
    }
    scroller.current?.scrollTo({ top: 0 });
    focusResult.current = source !== "link";
    try {
      let data;
      if (preset) {
        data = { mode: preset.mode, kind: "opinion", scores: preset.scores };
      } else {
        const res = await fetch(at("/api/ask"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: trimmed }),
        });
        data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Jev didn’t answer.");
      }
      if (data.blocked) {
        setStatus("blocked");
        counted(source, "refused");
        return;
      }
      setMode(data.mode);
      setKind(data.kind as Kind);
      setScores(data.scores);
      const v = verdictFor(data.scores, data.mode as Mode);
      setVerdict(v);
      setStatus("done");
      if (source !== "fixture") counted(source, v ? "answered" : "nobody");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Jev didn’t answer.");
      setStatus("error");
      if (source !== "fixture") counted(source, "error");
    }
  }, []);

  // After an ask the visitor started, move focus to the answer so keyboard and
  // screen-reader users land on it. Esc anywhere goes back to the start.
  useEffect(() => {
    if (status === "asking" || status === "idle" || !focusResult.current) return;
    focusResult.current = false;
    resultHead.current?.focus({ preventScroll: true });
  }, [status]);

  const clear = useCallback((history = true) => {
    setQuestion("");
    setAsked("");
    setVerdict(null);
    setScores({});
    setError("");
    setStatus("idle");
    setHover(null);
    if (history && window.location.search) window.history.pushState(null, "", window.location.pathname);
    inputEl.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && status !== "idle" && !(e.target instanceof HTMLInputElement)) clear();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, clear]);

  useEffect(() => {
    const onPop = () => {
      const q = new URLSearchParams(window.location.search).get("q");
      if (q) ask(q, "none", "back");
      else clear(false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [ask, clear]);

  // Shared links (?q=...) ask as soon as the pile's first settled frame is ready.
  // The physics effect already settles it before signaling ready.
  useEffect(() => {
    if (!initialQuestion || !ready) return;
    const frame = requestAnimationFrame(() =>
      ask(initialQuestion, initialAnswer ? "none" : "replace", initialAnswer ? "fixture" : "link", initialAnswer ?? undefined),
    );
    return () => cancelAnimationFrame(frame);
  }, [ask, initialAnswer, initialQuestion, ready]);

  // Tooltips from a tap fade on their own; mouse hover clears on leave.
  useEffect(() => {
    if (!hover) return;
    const t = setTimeout(() => setHover((h) => (h === hover ? null : h)), 2600);
    return () => clearTimeout(t);
  }, [hover]);

  // Keyboard: the pile is one tab stop. Arrow keys move between faces in
  // reading order, Enter or Space makes one hop.
  const pileOrder = useMemo(() => faces.filter((f) => !verdict?.ids.includes(f.id)), [faces, verdict]);
  const onPileKey = (e: React.KeyboardEvent, i: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      const next = (i + step + pileOrder.length) % pileOrder.length;
      setFocusIdx(next);
      const el = faceEls.current.get(pileOrder[next].id);
      el?.focus();
      if (el) setHover(anchor(pileOrder[next].id, el));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      hop(pileOrder[i].id);
    }
  };

  const hovered = hover ? byId.get(hover.id) : null;
  const top = verdict ? byId.get(verdict.ids[0]) : null;
  const others = verdict ? verdict.ids.slice(1) : [];
  const size = sizes(narrow, width);
  const tie = verdict?.tie ? byId.get(verdict.tie) : null;
  const sure = mode !== "out"; // "out" answers come from a checked list, not a Jev guess
  const reason = reasonForWinner(asked, top, scores, mode, kind);
  const shareText = top
    ? `Jev picked ${top.name}${sure ? ` (${pct(scores[top.id])})` : ""}: “${asked}”`
    : `“${asked}” on Jev!`;
  const more = EXAMPLES.filter((q) => q.toLowerCase() !== asked.toLowerCase());

  const slot = (id: string, px: number, focusable = true) => {
    const f = byId.get(id)!;
    return (
      <div
        ref={(n) => {
          if (n) slotEls.current.set(id, n);
          else slotEls.current.delete(id);
        }}
        tabIndex={focusable ? 0 : -1}
        role={focusable ? "img" : undefined}
        aria-hidden={focusable ? undefined : true}
        aria-label={focusable ? `${f.name}${sure ? `, ${pct(scores[id])}` : ""}` : undefined}
        onFocus={(e) => setHover(anchor(id, e.currentTarget))}
        onBlur={() => setHover((h) => (h?.id === id ? null : h))}
        className="shrink-0 rounded-full"
        style={{ width: px, height: px }}
      />
    );
  };

  const chip =
    "inline-flex h-11 shrink-0 items-center rounded-full border border-line bg-paper/90 px-4 text-sm text-ink-soft transition-[color,border-color,transform] duration-150 ease-out hover:border-ink/30 hover:text-ink active:scale-[0.97]";

  return (
    <div
      ref={stage}
      onPointerMove={nudge}
      onWheel={scrollFromAnywhere}
      onTouchStart={touchScroll}
      onTouchMove={touchScroll}
      className="relative h-svh w-full overflow-hidden select-none"
    >
      {/* The column scrolls when a big verdict outgrows the screen. It lets
          pointer events fall through to the pile except on its own content. */}
      <div
        ref={scroller}
        tabIndex={-1}
        className="no-scrollbar pointer-events-none relative z-20 h-full overflow-y-auto overscroll-contain"
      >
        <nav className="flex items-center justify-between px-3 text-xs text-ink-faint *:pointer-events-auto">
          <a href="https://bananaintelligence.ai" className="inline-flex h-11 items-center px-1 hover:text-ink">
            A Banana Intelligence product
          </a>
          <span className="flex items-center gap-3">
            <a href={at("/play")} className="inline-flex h-11 items-center px-1 hover:text-ink">
              Play
            </a>
            <a href={at("/questions")} className="hidden h-11 items-center px-1 hover:text-ink sm:inline-flex">
              Questions
            </a>
            <a href={at("/how-it-works")} className="inline-flex h-11 items-center px-1 hover:text-ink">
              How it works
            </a>
            <a href={at("/credits")} className="hidden h-11 items-center px-1 hover:text-ink sm:inline-flex">
              Photo credits
            </a>
          </span>
        </nav>

        <main className="mx-auto flex max-w-3xl flex-col items-center px-4 pb-8 *:pointer-events-auto">
          <h1
            className={`font-logo leading-none tracking-[-0.025em] text-jev ${
              answered ? "text-[2rem]" : "text-8xl"
            }`}
          >
            {answered ? (
              <button type="button" onClick={() => clear()} aria-label="Jev! Start over">
                Jev!
              </button>
            ) : (
              <>
                Jev!<span className="sr-only"> Ask Jev, an AI, about America’s 100 most famous politicians</span>
              </>
            )}
          </h1>
          {!answered && (
            <p className="mt-4 text-center text-base text-pretty text-ink-soft sm:mt-5 sm:text-xl">
              America’s 100 most famous politicians.<br className="sm:hidden" /> You ask. Jev, an AI, picks.
            </p>
          )}

          <form
            className={`w-full max-w-xl ${answered ? "mt-4" : "mt-8 sm:mt-12"}`}
            onSubmit={(e) => {
              e.preventDefault();
              if (!question.trim()) inputEl.current?.focus();
              else if (status !== "asking") ask(question);
            }}
          >
            <div className="flex h-14 items-center gap-1 rounded-2xl border border-ink/12 bg-paper pl-4 pr-2 transition-[border-color,box-shadow] duration-150 has-[input:focus-visible]:border-jev has-[input:focus-visible]:shadow-[0_0_0_1px_var(--color-jev)]">
              <input
                ref={inputEl}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") clear();
                }}
                maxLength={140}
                enterKeyHint="go"
                placeholder="Ask about any of the 100…"
                aria-label="Ask Jev about politicians"
                className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none sm:text-xl placeholder:text-ink-faint focus-visible:outline-none"
              />
              {(question || answered) && (
                <button
                  type="button"
                  onClick={() => clear()}
                  aria-label="Clear and start over"
                  title="Clear (Esc)"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-ink/5 hover:text-ink"
                >
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                    <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              )}
              <button
                type="submit"
                aria-disabled={!question.trim() || status === "asking"}
                className={`h-11 shrink-0 rounded-lg px-5 text-base font-semibold transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] ${
                  answered && question.trim() === asked
                    ? "bg-ink/5 text-ink-soft hover:bg-ink/10 hover:text-ink"
                    : "bg-jev text-paper hover:bg-jev-deep"
                }`}
              >
                Ask
              </button>
            </div>
          </form>

          {!answered && (
            // Phones get one swipeable row, the same as under an answer, so the
            // examples never run into the pile on short screens.
            <div className="no-scrollbar -mx-4 mt-6 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:mx-0 sm:w-full sm:max-w-xl sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0 sm:[mask-image:none]">
              {EXAMPLES.filter((q) => q !== example?.question || !exampleVerdict)
                .slice(0, narrow ? EXAMPLES.length : 3)
                .map((q) => (
                <button key={q} type="button" onClick={() => ask(q, "push", "example")} className={chip}>
                  {q}
                </button>
              ))}
            </div>
          )}

          {!answered && example && exampleVerdict && (
            <ExampleCard
              example={example}
              verdict={exampleVerdict}
              byId={byId}
              slot={slot}
              narrow={narrow}
              onOpen={() => ask(example.question, "push", "example", example)}
            />
          )}

          <div
            ref={resultHead}
            tabIndex={-1}
            aria-live="polite"
            className={`w-full outline-none ${
              status === "done" || status === "blocked" || status === "error"
                ? "mt-8 pb-8"
                : ""
            }`}
          >
            {status === "asking" && (
              <p className="mt-8 text-center text-base text-ink-soft">Jev is weighing all 100…</p>
            )}
            {status === "error" && (
              <div className="rise flex flex-col items-center gap-3 pt-6 text-center">
                <h2 className="text-base font-semibold text-ink">{error}</h2>
                <button type="button" onClick={() => ask(asked, "none", "retry")} className={chip}>
                  Try again
                </button>
              </div>
            )}
            {status === "blocked" && (
              <div className="rise pt-6 text-center">
                <h2 className="text-xl font-semibold tracking-[-0.01em] text-balance text-ink">Jev won’t touch that one.</h2>
                <p className="mt-2 text-base text-ink-soft">No guessing about abuse or private lives.</p>
              </div>
            )}
            {status === "done" && !verdict && (
              <div className="rise pt-6 text-center">
                {mode === "strict" ? (
                  <>
                    <h2 className="text-xl font-semibold tracking-[-0.01em] text-balance text-ink">Jev isn’t sure enough to name anyone.</h2>
                    <p className="mt-2 text-base text-ink-soft">Accusations need 90% or better.</p>
                  </>
                ) : (
                  <>
                    <h2 className="text-xl font-semibold tracking-[-0.01em] text-balance text-ink">Jev says: nobody.</h2>
                    <p className="mt-2 text-base text-ink-soft">No one scored high enough to name.</p>
                  </>
                )}
                <CandidateLink />
              </div>
            )}

            {status === "done" && verdict && top && (
              <section className="flex flex-col items-center pt-4 sm:pt-8">
                {slot(top.id, size.hero)}
                {/* The answer is the biggest thing on screen: name, then how sure. */}
                <h2 className="rise mt-6 text-center font-logo text-5xl leading-none tracking-[-0.02em] text-balance text-ink [animation-delay:80ms] motion-reduce:[animation-delay:0ms] sm:text-[4rem]">
                  {top.name}
                </h2>
                <p className="rise mt-4 flex items-baseline justify-center gap-2 [animation-delay:120ms] motion-reduce:[animation-delay:0ms]">
                  {sure ? (
                    <>
                      <span className="text-[2rem] leading-none font-semibold tracking-[-0.02em] text-ink">{pct(scores[top.id])}</span>
                      <span className="text-base text-ink-soft">{verdict.label}</span>
                    </>
                  ) : (
                    <span className="text-base text-ink-soft">On the public record</span>
                  )}
                </p>
                {sure && tie && (
                  <p className="rise mt-1 text-center text-sm text-ink-soft [animation-delay:120ms] motion-reduce:[animation-delay:0ms]">
                    {pct(scores[tie.id]) === pct(scores[top.id]) ? "Tied with" : "A near tie with"} {tie.name} at{" "}
                    {pct(scores[tie.id])}
                  </p>
                )}
                {reason && (
                  <p className="rise mt-3 text-center text-sm text-ink-soft [animation-delay:140ms] motion-reduce:[animation-delay:0ms]">
                    {reason}
                  </p>
                )}

                <div className="mt-8">
                  <Share question={asked} text={shareText} />
                </div>
                <p className="mt-4 text-center text-xs text-ink-soft">
                  {sure ? (
                    <>
                      “{asked}” · {kind === "fact" ? "Jev’s read of the public record, not a fact-check." : "Jev’s opinion, not fact."}{" "}
                                            <a href={at("/how-it-works")} className="font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink">
                        Blame Jev.
                      </a>
                    </>
                  ) : (
                    <>Answered only from politicians who have said so publicly.</>
                  )}
                </p>
                <CandidateLink />
                {others.length > 0 && !othersOpen && (
                  <button
                    type="button"
                    onClick={() => setOthersOpen(true)}
                    className="mt-8 inline-flex h-11 items-center gap-1 rounded-full px-4 text-sm font-medium text-ink-soft hover:bg-ink/5 hover:text-ink"
                  >
                    See who else floated up ({others.length})
                  </button>
                )}
                {others.length > 0 && othersOpen && (
                  <div className="mt-8 flex w-full flex-col items-center">
                    <h3 className="text-sm font-medium text-ink-soft">
                      Also floated up <span className="tabular-nums">{others.length}</span>
                    </h3>
                    <ul className="mt-4 flex max-w-2xl justify-center gap-x-3">
                      {others.slice(0, size.named).map((id) => (
                        <li key={id} className="flex w-[76px] shrink-0 flex-col items-center">
                          {slot(id, size.other)}
                          <span className="mt-2 text-center text-xs leading-tight font-medium text-balance text-ink">
                            {byId.get(id)!.name}
                          </span>
                          {sure && <span className="text-xs tabular-nums text-ink-soft">{pct(scores[id])}</span>}
                        </li>
                      ))}
                    </ul>
                    {others.length > size.named && (
                      <>
                        {/* The names are the answer, so every pick is listed, not just pictured. */}
                        <ul className="mt-4 flex max-w-xl flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-ink-soft">
                          {(showAll ? others.slice(size.named) : others.slice(size.named, size.named + (narrow ? 6 : 12))).map((id) => (
                            <li key={id} className="whitespace-nowrap">
                              <span className="text-ink">{byId.get(id)!.name}</span>
                              {sure && <span> {pct(scores[id])}</span>}
                            </li>
                          ))}
                          {!showAll && others.length - size.named > (narrow ? 6 : 12) && (
                            <li>
                              <button
                                type="button"
                                onClick={() => setShowAll(true)}
                                className="-my-3 inline-flex min-h-11 items-center font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
                              >
                                and {others.length - size.named - (narrow ? 6 : 12)} more
                              </button>
                            </li>
                          )}
                        </ul>
                      </>
                    )}
                  </div>
                )}

              </section>
            )}

            {status === "done" && canScatter(scores, mode) && (
              <figure className="mt-12 w-full">
                <figcaption className="ml-11 flex justify-between text-sm font-medium text-ink-soft">
                  <span>All 100 faces</span><span>Jev’s score ↑</span>
                </figcaption>
                <div className="mt-3 flex gap-2">
                  <div aria-hidden className="flex w-9 shrink-0 flex-col justify-between py-1 text-right text-xs tabular-nums text-ink-faint">
                    <span>100%</span><span>50%</span><span>0%</span>
                  </div>
                  {/* A still photo fills the chart cell while its face is up in the answer. */}
                  <div ref={chartEl} className="relative w-full border-y border-line" style={{ height: chart?.height ?? (narrow ? 330 : 360) }}>
                    <span aria-hidden className="absolute inset-x-0 top-1/2 border-t border-line" />
                    {chart && (
                      <svg
                        aria-hidden
                        className="pointer-events-none absolute inset-0 z-20 overflow-visible text-ink-faint"
                        width={chartW}
                        height={chart.height}
                        viewBox={`0 0 ${chartW} ${chart.height}`}
                      >
                        {chart.labels.map((label) => (
                          <line key={label.id} {...label.leader} stroke="currentColor" strokeWidth="1" />
                        ))}
                      </svg>
                    )}
                    {chart?.dots.map((dot) => {
                      const rank = picks.indexOf(dot.id);
                      const featured = rank >= 0 && rank < 3;
                      const px = featured ? (narrow ? 30 : 38) : chart.size;
                      const style = { left: dot.x - px / 2, top: dot.y - px / 2, width: px, height: px };
                      return (
                        <span key={dot.id} className={`absolute z-10 rounded-full ${picks.includes(dot.id) ? "ring-2 ring-jev" : ""} ${featured ? "z-30 ring-[3px]" : ""}`} style={style}>
                          {floatIds.includes(dot.id) ? (
                            <span aria-hidden className="absolute inset-0 overflow-hidden rounded-full">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={byId.get(dot.id)!.img} alt="" width={px} height={px} className="h-full w-full object-cover object-top" />
                            </span>
                          ) : slot(dot.id, px, false)}
                        </span>
                      );
                    })}
                    {chart?.labels.map((label) => (
                      <span
                        key={label.id}
                        aria-hidden
                        className="absolute z-40 flex flex-col items-center justify-center rounded bg-paper/95 font-semibold text-ink shadow-sm"
                        style={{
                          left: label.x,
                          top: label.y,
                          width: label.width,
                          height: label.height,
                          fontSize: label.fontSize,
                          lineHeight: `${label.fontSize}px`,
                        }}
                      >
                        {label.lines.map((line) => <span key={line}>{line}</span>)}
                      </span>
                    ))}
                  </div>
                </div>
                <div aria-hidden className="ml-11 flex justify-between pt-1.5 text-xs text-ink-faint">
                  <span>Democrats</span><span>Other / none</span><span>Republicans</span>
                </div>
                <p aria-hidden className="ml-11 mt-2 text-center text-xs font-medium text-ink-soft">Party, left to right →</p>
                <p className="sr-only">
                  All 100 faces are plotted by score and recorded party affiliation. Spacing within each party group is for visibility, not an ideological score.
                </p>
              </figure>
            )}

            {(status === "done" || status === "blocked" || status === "error") && (
              <div className="mt-12 flex flex-col items-center border-t border-line pt-8">
                <h3 className="text-sm font-medium text-ink-soft">Ask another</h3>
                <div className="no-scrollbar -mx-4 mt-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:mx-0 sm:w-full sm:justify-center sm:overflow-visible sm:px-0 sm:[mask-image:none]">
                  {more.slice(0, narrow ? more.length : 3).map((q) => (
                    <button key={q} type="button" onClick={() => ask(q, "push", "example")} className={chip}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>
        <footer className="relative z-40 mx-auto max-w-3xl px-4 pb-8 text-center *:pointer-events-auto">
          <div className="mx-auto w-fit rounded-3xl bg-paper/90 px-6 py-3 backdrop-blur-sm">
          <div className="mb-4">
            <a
              href="https://natepeace.com/games/new-earth/?ct=jev-next"
              onClick={() => track("next_game", { to: "new-earth" })}
              className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold text-ink transition-colors hover:border-ink-soft"
            >
              Next game: New Earth
            </a>
          </div>
          <FooterLink />
          </div>
        </footer>
      </div>

      {/* While Jev weighs the pile, a soft band of light passes over it. */}
      {status === "asking" && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[15] h-1/2 overflow-hidden motion-reduce:hidden"
          style={{ maskImage: "linear-gradient(to bottom, transparent, black 40%)" }}
        >
          <div
            className="h-full w-1/2"
            style={{
              background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.55) 45%, rgba(255,255,255,0.55) 55%, transparent)",
              animation: "sweep 1.1s cubic-bezier(0.45, 0, 0.55, 1) infinite",
            }}
          />
        </div>
      )}

      {/* Faces share one layer; the physics loop writes their size, position, and z-order. */}
      <div
        role="group"
        aria-label="The pile of 100 politicians. Use arrow keys to move between faces, Enter to make one hop."
        className={`pointer-events-none absolute inset-0 transition-opacity duration-200 ease-out ${pileShown ? "" : "opacity-0"}`}
      >
        {r > 0 &&
          faces.map((f) => {
            const i = pileOrder.indexOf(f);
            const inPile = i !== -1;
            return (
              <div
                key={f.id}
                ref={(n) => {
                  if (n) faceEls.current.set(f.id, n);
                  else faceEls.current.delete(f.id);
                }}
                role={inPile ? "button" : undefined}
                aria-label={inPile ? `${f.name}, ${f.role}` : undefined}
                aria-hidden={inPile ? undefined : true}
                tabIndex={inPile ? (i === Math.min(focusIdx, pileOrder.length - 1) ? 0 : -1) : -1}
                onKeyDown={inPile ? (e) => onPileKey(e, i) : undefined}
                onFocus={(e) => setHover(anchor(f.id, e.currentTarget))}
                onBlur={() => setHover((h) => (h?.id === f.id ? null : h))}
                onPointerEnter={(e) => e.pointerType === "mouse" && setHover(anchor(f.id, e.currentTarget))}
                onPointerDown={(e) => grab(e, f.id)}
                onPointerMove={moveDrag}
                onPointerUp={release}
                onPointerCancel={release}
                onPointerLeave={(e) => e.pointerType === "mouse" && setHover((h) => (h?.id === f.id ? null : h))}
                className="face-pending pointer-events-auto absolute left-0 top-0 cursor-grab touch-none overflow-hidden rounded-full bg-line shadow-[0_1px_2px_rgba(0,0,0,0.18),0_4px_10px_rgba(0,0,0,0.10)] ring-2 ring-paper transition-[filter,opacity] duration-700 ease-out will-change-transform active:cursor-grabbing"
                style={{ width: r * 2, height: r * 2, transform: "translate(-200px, -200px)" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={(img) => {
                    if (img?.complete && img.naturalWidth) faceLoaded(img.parentElement);
                  }}
                  onLoad={(e) => faceLoaded(e.currentTarget.parentElement)}
                  src={f.img}
                  alt=""
                  draggable={false}
                  loading="eager"
                  className="h-full w-full object-cover"
                  style={{ objectPosition: "50% 22%" }}
                />
              </div>
            );
          })}
      </div>

      {/* The name tag sits beside the face it names, never over the controls. */}
      {hovered && hover && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-40 max-w-[min(20rem,calc(100vw-2rem))] truncate rounded-full bg-ink px-4 py-2 text-sm text-paper shadow-[0_2px_4px_rgba(0,0,0,0.12),0_8px_24px_rgba(0,0,0,0.16)]"
          style={{ left: hover.x, top: hover.y, transform: `translate(-50%, ${hover.below ? "0" : "-100%"})` }}
        >
          <span className="font-medium">{hovered.name}</span>
          <span className="text-paper/70"> · {hovered.role}</span>
          {scores[hovered.id] !== undefined && sure && (
            <span className="tabular-nums text-paper/70"> · {pct(scores[hovered.id])}</span>
          )}
        </div>
      )}
    </div>
  );
}

function CandidateLink() {
  return (
    <a
      href="https://plainballot.com/?ct=jev"
      target="_blank"
      rel="noopener"
      className="mt-3 inline-flex min-h-11 items-center text-sm text-ink-soft underline decoration-ink/30 underline-offset-4 hover:text-ink hover:decoration-ink"
    >
      See where your own candidates stand
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function ExampleCard({
  example,
  verdict,
  byId,
  slot,
  narrow,
  onOpen,
}: {
  example: Example;
  verdict: Verdict;
  byId: Map<string, Face>;
  slot: (id: string, px: number, focusable?: boolean) => React.ReactNode;
  narrow: boolean;
  onOpen: () => void;
}) {
  const top = byId.get(verdict.ids[0])!;
  const p = pct(example.scores[top.id]);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Jev on “${example.question}”: ${top.name}, ${p}. Open the full answer.`}
      className="group mt-8 w-full max-w-xl rounded-2xl border border-line bg-paper px-4 py-5 text-left sm:mt-12 transition-[border-color,transform] duration-150 ease-out hover:border-ink/20 active:scale-[0.99]"
    >
      <span className="flex items-center gap-4">
        <Still id={top.id} src={top.img} px={narrow ? 72 : 88} slot={slot} eager />
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-ink-soft">“{example.question}”</span>
          <span className="mt-1 block font-logo text-2xl leading-tight tracking-[-0.01em] text-ink sm:text-[2rem]">
            {top.name}
          </span>
          <span className="mt-1 block text-sm text-ink-soft">
            <span className="font-semibold text-ink">{p}</span> {verdict.label}
          </span>
        </span>
        <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" className="hidden shrink-0 text-ink-faint transition-transform duration-150 group-hover:translate-x-0.5 sm:block">
          <path d="M6 3.5l4.5 4.5L6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </button>
  );
}

// The example's photos are in the server HTML, so they show on first paint.
// The floating face from the pile lands exactly on top of its still.
function Still({
  id,
  src,
  px,
  slot,
  eager = false,
}: {
  id: string;
  src: string;
  px: number;
  slot: (id: string, px: number, focusable?: boolean) => React.ReactNode;
  eager?: boolean;
}) {
  return (
    <span className="relative block shrink-0 rounded-full" style={{ width: px, height: px }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        width={px}
        height={px}
        fetchPriority={eager ? "high" : "auto"}
        data-still={id}
        className="absolute inset-0 h-full w-full rounded-full object-cover ring-2 ring-paper shadow-[0_1px_2px_rgba(0,0,0,0.18),0_4px_10px_rgba(0,0,0,0.10)]"
        style={{ objectPosition: "50% 22%" }}
      />
      {slot(id, px, false)}
    </span>
  );
}

// All charts start from one normalized beeswarm. A renderer only scales these
// coordinates to its canvas, so the same person stays in the same relative
// place on the page and on the share card.

export type Party = "D" | "R" | "I" | "Other" | "None";
export type Dot = { id: string; x: number; y: number };
export type UnitDot = Dot;
export type ScatterCircle = Dot & { radius: number };
export type ScatterLabelSide = "right" | "left" | "above" | "below";
export type ScatterLabelPlacement = {
  id: string;
  lines: string[];
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  side: ScatterLabelSide;
  leader: { x1: number; y1: number; x2: number; y2: number };
};

export const canScatter = (scores: Record<string, number>, mode: string) =>
  mode === "normal" && Object.keys(scores).length >= 90;

type Group = "D" | "R" | "Other";

const group = (party: Party): Group => (party === "D" || party === "R" ? party : "Other");
const band = (party: Group): [number, number] =>
  party === "D" ? [0, 0.352] : party === "R" ? [0.648, 1] : [0.414, 0.586];

function hash(id: string) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

// These normalized steps make a hexagonal lattice with enough clearance on
// the narrowest supported chart. Rows stay close to the real score while the
// staggered columns read as a beeswarm instead of a stack along the floor.
const X_STEP = 0.0585;
const Y_STEP = 0.036;

type Scored = { id: string; target: number };
type RowSlot = { row: number; y: number };
type Placed = UnitDot & { target: number; baseX: number; baseY: number; left: number; right: number };

const referenceCharts = [
  { width: 250, height: 330, size: 13 },
  { width: 309, height: 400, size: 13 },
  { width: 600, height: 450, size: 20 },
  { width: 684, height: 360, size: 18 },
];

function rowXs(row: number, left: number, right: number) {
  const xs: number[] = [];
  for (let x = left + (row % 2) * X_STEP / 2; x <= right + 1e-9; x += X_STEP) xs.push(x);
  return xs;
}

// Match sorted scores to a subset of sorted lattice rows. This small dynamic
// program minimizes vertical displacement globally, rather than letting a
// greedy collision resolver push the last low scorers far up the chart.
function assignRows(points: Scored[], left: number, right: number) {
  const slots: RowSlot[] = [];
  for (let row = 0; row <= Math.floor(1 / Y_STEP); row++) {
    const y = row * Y_STEP;
    for (let i = 0; i < rowXs(row, left, right).length; i++) slots.push({ row, y });
  }

  const n = points.length;
  const m = slots.length;
  const costs = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Number.POSITIVE_INFINITY));
  const take = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let j = 0; j <= m; j++) costs[0][j] = 0;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const skip = costs[i][j - 1];
      const offset = points[i - 1].target - slots[j - 1].y;
      const use = costs[i - 1][j - 1] + offset * offset;
      if (use <= skip) {
        costs[i][j] = use;
        take[i][j] = 1;
      } else {
        costs[i][j] = skip;
      }
    }
  }

  if (!Number.isFinite(costs[n][m])) throw new Error("Scatter chart has too many faces");
  const assigned: { point: Scored; slot: RowSlot }[] = [];
  for (let i = n, j = m; i > 0;) {
    if (take[i][j]) {
      assigned.push({ point: points[i - 1], slot: slots[j - 1] });
      i--;
      j--;
    } else {
      j--;
    }
  }
  return assigned.reverse();
}

export function scatterLayout(scores: Record<string, number>, parties: Record<string, Party>): UnitDot[] {
  const dots: Placed[] = [];
  for (const party of ["D", "Other", "R"] as const) {
    const [left, right] = band(party);
    const points = Object.entries(scores)
      .filter(([id]) => group(parties[id] ?? "None") === party)
      .map(([id, score]) => ({ id, target: 1 - Math.max(0, Math.min(1, score)) }))
      .sort((a, b) => a.target - b.target || a.id.localeCompare(b.id));
    const byRow = new Map<number, Scored[]>();
    for (const { point, slot } of assignRows(points, left, right)) {
      const row = byRow.get(slot.row) ?? [];
      row.push(point);
      byRow.set(slot.row, row);
    }

    for (const [row, rowPoints] of byRow) {
      const available = rowXs(row, left, right);
      rowPoints.sort((a, b) => hash(a.id) - hash(b.id) || a.id.localeCompare(b.id));
      for (const point of rowPoints) {
        const preferred = left + (hash(point.id) / 0xffffffff) * (right - left);
        let best = 0;
        for (let i = 1; i < available.length; i++) {
          if (Math.abs(available[i] - preferred) < Math.abs(available[best] - preferred)) best = i;
        }
        const [x] = available.splice(best, 1);
        const y = row * Y_STEP;
        dots.push({ id: point.id, x, y, target: point.target, baseX: x, baseY: y, left, right });
      }
    }
  }

  // Loosen the visible lattice without giving up its guarantees. Each move is
  // deterministic, stays close to the assigned score, and is accepted only if
  // faces remain separate in every chart shape used by the app and fixtures.
  const valid = (dot: Placed, x: number, y: number) => {
    if (x < dot.left || x > dot.right || y < 0 || y > 1 || Math.abs(y - dot.target) > 0.05) return false;
    for (const other of dots) {
      if (other === dot) continue;
      for (const chart of referenceCharts) {
        const dx = (x - other.x) * (chart.width - chart.size);
        const dy = (y - other.y) * (chart.height - chart.size);
        if (Math.hypot(dx, dy) < chart.size + 0.02) return false;
      }
    }
    return true;
  };

  for (let pass = 0; pass < 2; pass++) {
    const ordered = [...dots].sort((a, b) => hash(`${a.id}:${pass}`) - hash(`${b.id}:${pass}`) || a.id.localeCompare(b.id));
    for (const dot of ordered) {
      let state = hash(`${dot.id}:jitter:${pass}`);
      const random = () => ((state = Math.imul(state ^ (state >>> 15), 2246822507) >>> 0) / 0xffffffff);
      let best: { x: number; y: number; distance: number } | null = null;
      for (let attempt = 0; attempt < 50; attempt++) {
        const x = dot.baseX + (random() * 2 - 1) * 0.014;
        const y = dot.baseY + (random() * 2 - 1) * 0.014;
        if (!valid(dot, x, y)) continue;
        const distance = Math.hypot(x - dot.x, y - dot.y);
        if (!best || distance > best.distance) best = { x, y, distance };
      }
      if (best) {
        dot.x = best.x;
        dot.y = best.y;
      }
    }
  }

  return dots.map(({ id, x, y }) => ({ id, x, y }));
}

export function scatter(
  scores: Record<string, number>,
  parties: Record<string, Party>,
  { width, height, size }: { width: number; height: number; size: number },
): Dot[] {
  return scatterLayout(scores, parties).map(({ id, x, y }) => ({
    id,
    x: size / 2 + x * (width - size),
    y: size / 2 + y * (height - size),
  }));
}

// Keep chart labels compact enough to sit beside their face. Two balanced
// lines preserve the full name while leaving useful clear space on phones.
function labelLines(text: string) {
  const words = text.trim().split(/\s+/);
  if (words.length < 2) return [text];

  let best = [text];
  let bestScore = Number.POSITIVE_INFINITY;
  for (let split = 1; split < words.length; split++) {
    const lines = [words.slice(0, split).join(" "), words.slice(split).join(" ")];
    const score = Math.max(...lines.map((line) => line.length)) * 3 + Math.abs(lines[0].length - lines[1].length);
    if (score < bestScore) {
      best = lines;
      bestScore = score;
    }
  }
  return best;
}

function labelSize(text: string, fontSize: number) {
  const lines = labelLines(text);
  // The fixed box is deliberately a little wider than Geist Sans at 600.
  // Renderers use this exact box, so collision math and pixels stay in sync.
  const width = Math.ceil(Math.max(...lines.map((line) => line.length)) * fontSize * 0.62) + 12;
  return { lines, width, height: lines.length * fontSize + 4 };
}

function boxHitsCircle(
  box: Pick<ScatterLabelPlacement, "x" | "y" | "width" | "height">,
  circle: ScatterCircle,
) {
  const closestX = Math.max(box.x, Math.min(circle.x, box.x + box.width));
  const closestY = Math.max(box.y, Math.min(circle.y, box.y + box.height));
  return Math.hypot(circle.x - closestX, circle.y - closestY) < circle.radius;
}

function boxesOverlap(
  a: Pick<ScatterLabelPlacement, "x" | "y" | "width" | "height">,
  b: Pick<ScatterLabelPlacement, "x" | "y" | "width" | "height">,
) {
  return a.x + a.width > b.x && b.x + b.width > a.x && a.y + a.height > b.y && b.y + b.height > a.y;
}

export function placeScatterLabels(
  circles: ScatterCircle[],
  labels: { id: string; text: string; fontSize: number }[],
  {
    width,
    height,
    gap = 4,
    overflow = {},
  }: {
    width: number;
    height: number;
    gap?: number;
    overflow?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
  },
) {
  const circleById = new Map(circles.map((circle) => [circle.id, circle]));
  const placed: ScatterLabelPlacement[] = [];
  const ordered = labels
    .map((label, order) => ({ ...label, order, circle: circleById.get(label.id) }))
    .filter((label): label is typeof label & { circle: ScatterCircle } => Boolean(label.circle))
    .sort((a, b) => a.circle.x - b.circle.x || a.circle.y - b.circle.y || a.order - b.order);
  const sides: ScatterLabelSide[] = ["right", "left", "above", "below"];
  const bounds = {
    top: -(overflow.top ?? 0),
    right: width + (overflow.right ?? 0),
    bottom: height + (overflow.bottom ?? 0),
    left: -(overflow.left ?? 0),
  };

  for (const label of ordered) {
    const { lines, width: labelWidth, height: labelHeight } = labelSize(label.text, label.fontSize);
    let choice: ScatterLabelPlacement | null = null;

    // The first pass is the four close candidates. If a dense row blocks all
    // four, walk the same directions outward in 2px steps and retain a leader.
    for (let extra = 0; extra <= width + height && !choice; extra += 2) {
      for (const side of sides) {
        const distance = label.circle.radius + gap + extra;
        let x = label.circle.x - labelWidth / 2;
        let y = label.circle.y - labelHeight / 2;
        if (side === "right") x = label.circle.x + distance;
        if (side === "left") x = label.circle.x - distance - labelWidth;
        if (side === "above") y = label.circle.y - distance - labelHeight;
        if (side === "below") y = label.circle.y + distance;

        const leader =
          side === "right"
            ? { x1: label.circle.x + label.circle.radius, y1: label.circle.y, x2: x, y2: y + labelHeight / 2 }
            : side === "left"
              ? { x1: label.circle.x - label.circle.radius, y1: label.circle.y, x2: x + labelWidth, y2: y + labelHeight / 2 }
              : side === "above"
                ? { x1: label.circle.x, y1: label.circle.y - label.circle.radius, x2: x + labelWidth / 2, y2: y + labelHeight }
                : { x1: label.circle.x, y1: label.circle.y + label.circle.radius, x2: x + labelWidth / 2, y2: y };
        const candidate: ScatterLabelPlacement = {
          id: label.id,
          lines,
          x,
          y,
          width: labelWidth,
          height: labelHeight,
          fontSize: label.fontSize,
          side,
          leader,
        };
        if (
          x < bounds.left ||
          x + labelWidth > bounds.right ||
          y < bounds.top ||
          y + labelHeight > bounds.bottom ||
          circles.some((circle) => boxHitsCircle(candidate, circle)) ||
          placed.some((other) => boxesOverlap(candidate, other))
        ) {
          continue;
        }
        choice = candidate;
        break;
      }
    }
    if (choice) placed.push(choice);
  }

  const byId = new Map(placed.map((label) => [label.id, label]));
  return labels.flatMap((label) => {
    const placement = byId.get(label.id);
    return placement ? [placement] : [];
  });
}

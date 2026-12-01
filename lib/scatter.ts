// A face occupies one cell so all 100 remain visible, even when many scores
// are identical. The horizontal groups are recorded party affiliations, not
// an invented measure of each person's ideology.

export type Party = "D" | "R" | "I" | "Other" | "None";
export type Dot = { id: string; x: number; y: number };

export const canScatter = (scores: Record<string, number>, mode: string) =>
  mode === "normal" && Object.keys(scores).length >= 90;

const band = (party: Party): [number, number] =>
  party === "D" ? [0, 0.38] : party === "R" ? [0.62, 1] : [0.4, 0.6];

function hash(id: string) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function scatter(
  scores: Record<string, number>,
  parties: Record<string, Party>,
  { width, height, size }: { width: number; height: number; size: number },
): Dot[] {
  const step = size + 2;
  const rows = Math.max(1, Math.floor(height / step));
  const occupied = new Set<string>();
  const dots: Dot[] = [];
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  for (const [id, score] of ranked) {
    const [start, end] = band(parties[id] ?? "None");
    const left = start * width + size / 2;
    const right = end * width - size / 2;
    const cols = Math.max(1, Math.floor((right - left) / step) + 1);
    const first = left + (right - left - (cols - 1) * step) / 2;
    const preferredRow = Math.round((1 - Math.max(0, Math.min(1, score))) * (rows - 1));
    const preferredCol = hash(id) % cols;
    let placed = false;
    for (let distance = 0; distance < rows && !placed; distance++) {
      for (const row of [preferredRow - distance, preferredRow + distance]) {
        if (row < 0 || row >= rows || (distance === 0 && row !== preferredRow)) continue;
        for (let offset = 0; offset < cols; offset++) {
          const col = (preferredCol + offset) % cols;
          const key = `${row}:${Math.round(start * 100)}:${col}`;
          if (occupied.has(key)) continue;
          occupied.add(key);
          dots.push({ id, x: first + col * step, y: size / 2 + row * step });
          placed = true;
          break;
        }
        if (placed) break;
      }
    }
    if (!placed) throw new Error("Scatter chart is too small for all faces");
  }
  return dots;
}

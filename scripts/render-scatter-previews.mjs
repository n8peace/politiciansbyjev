import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import React from "react";
import { ImageResponse } from "next/og.js";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "preview");
const h = React.createElement;
const PAPER = "#fcfbf8";
const INK = "#151515";
const SOFT = "#5b5b5b";
const RED = "#e1261c";
const DISPLAY_URL = "natepeace.com/games/politicians-by-jev";

async function dataImage(directory, id) {
  const buffer = await readFile(path.join(ROOT, "public/faces", directory, `${id}.jpg`));
  return `data:image/jpeg;base64,${buffer.toString("base64")}`;
}

async function renderMobile() {
  const roster = JSON.parse(await readFile(path.join(ROOT, "data/politicians.json"), "utf8"));
  const { placeScatterLabels, scatter } = await import(pathToFileURL(path.join(ROOT, "lib/scatter.ts")));
  const { scatterFixture } = await import(pathToFileURL(path.join(ROOT, "lib/scatter-fixture.ts")));
  const { verdictFor } = await import(pathToFileURL(path.join(ROOT, "lib/verdict.ts")));
  const fixture = scatterFixture(roster);
  const verdict = verdictFor(fixture.scores, fixture.mode);
  if (!verdict) throw new Error("Fixture has no verdict");
  const byId = new Map(roster.map((person) => [person.id, person]));
  const parties = Object.fromEntries(roster.map((person) => [person.id, person.party]));
  const dots = scatter(fixture.scores, parties, { width: 309, height: 400, size: 13 });
  const picks = new Set(verdict.ids);
  const layer = (id) => {
    const rank = verdict.ids.indexOf(id);
    return rank >= 0 && rank < 3 ? 2 : picks.has(id) ? 1 : 0;
  };
  const order = [...dots].sort((a, b) => layer(a.id) - layer(b.id));
  const sources = await Promise.all(order.map((dot) => dataImage(picks.has(dot.id) ? "sm" : "gray", dot.id)));
  const top = byId.get(verdict.ids[0]);
  const topImage = await dataImage("", top.id);
  const featuredIds = verdict.ids.slice(0, 3);
  const featured = new Set(featuredIds);
  const circles = dots.map((dot) => ({
    ...dot,
    radius: featured.has(dot.id) ? 18 : picks.has(dot.id) ? 8.5 : 6.5,
  }));
  const labels = placeScatterLabels(
    circles,
    featuredIds.map((id) => ({ id, text: byId.get(id).name, fontSize: 9 })),
    { width: 309, height: 400, overflow: { top: 16, right: 20, bottom: 16, left: 46 } },
  );

  const chartFaces = order.map((dot, index) => {
    const picked = picks.has(dot.id);
    const rank = verdict.ids.indexOf(dot.id);
    const featured = rank >= 0 && rank < 3;
    const faceSize = featured ? 30 : 13;
    return h("div", {
      key: dot.id,
      style: {
        display: "flex",
        position: "absolute",
        left: dot.x - faceSize / 2,
        top: dot.y - faceSize / 2,
        width: faceSize,
        height: faceSize,
        border: picked ? `${featured ? 3 : 2}px solid ${RED}` : "none",
        borderRadius: faceSize,
        boxShadow: picked ? "0 1px 3px rgba(0,0,0,.28)" : "none",
        opacity: picked ? 1 : 0.8,
      },
    }, h("img", {
      src: sources[index],
      width: faceSize,
      height: faceSize,
      style: { width: "100%", height: "100%", borderRadius: faceSize, objectFit: "cover", objectPosition: "50% 22%" },
    }));
  });

  const chartLeaders = h(
    "svg",
    { width: 309, height: 400, viewBox: "0 0 309 400", style: { position: "absolute", inset: 0, overflow: "visible" } },
    labels.map((label) => h("line", { key: label.id, ...label.leader, stroke: "#8b8b86", strokeWidth: 1 })),
  );
  const chartLabels = labels.map((label) => h(
    "span",
    {
      key: label.id,
      style: {
        display: "flex",
        position: "absolute",
        left: label.x,
        top: label.y,
        width: label.width,
        height: label.height,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 4,
        background: PAPER,
        color: INK,
        fontSize: label.fontSize,
        lineHeight: `${label.fontSize}px`,
        fontWeight: 600,
        boxShadow: "0 1px 2px rgba(0,0,0,.14)",
      },
    },
    ...label.lines.map((line) => h("span", { key: line, style: { display: "flex" } }, line)),
  ));

  const chart = h(
    "div",
    { style: { display: "flex", position: "absolute", left: 46, top: 298, width: 309, height: 400, borderTop: "1px solid #d9d7d1", borderBottom: "1px solid #d9d7d1" } },
    h("div", { style: { display: "flex", position: "absolute", inset: "0 auto 0 0", width: "38%", background: "#eef3f8" } }),
    h("div", { style: { display: "flex", position: "absolute", inset: "0 38% 0 38%", background: "#f1f0ec" } }),
    h("div", { style: { display: "flex", position: "absolute", inset: "0 0 0 62%", background: "#f8eeee" } }),
    h("div", { style: { display: "flex", position: "absolute", left: 0, right: 0, top: 199, borderTop: "1px solid #d9d7d1" } }),
    h("div", { style: { display: "flex", position: "absolute", left: "38%", top: 0, bottom: 0, borderLeft: "1px solid #dedcd6" } }),
    h("div", { style: { display: "flex", position: "absolute", left: "62%", top: 0, bottom: 0, borderLeft: "1px solid #dedcd6" } }),
    chartLeaders,
    ...chartFaces,
    ...chartLabels,
  );

  const root = h(
    "div",
    { style: { display: "flex", position: "relative", width: 375, height: 812, background: PAPER, color: INK, fontFamily: "Geist" } },
    h("div", { style: { display: "flex", position: "absolute", left: 18, top: 16, fontFamily: "Archivo Black", fontSize: 34, letterSpacing: -1, color: RED } }, "Jev!"),
    h("div", { style: { display: "flex", position: "absolute", right: 18, top: 20, padding: "8px 15px", borderRadius: 18, background: RED, color: PAPER, fontSize: 14, fontWeight: 600 } }, "Share"),
    h("div", { style: { display: "flex", position: "absolute", left: 20, top: 66, width: 335, color: SOFT, fontSize: 23, lineHeight: 1.15, fontWeight: 500 } }, `“${fixture.question}”`),
    h(
      "div",
      { style: { display: "flex", position: "absolute", left: 20, top: 128, alignItems: "center" } },
      h("div", { style: { display: "flex", width: 78, height: 78, borderRadius: 78, overflow: "hidden", border: `3px solid ${PAPER}`, boxShadow: "0 5px 18px rgba(0,0,0,.18)" } }, h("img", { src: topImage, width: 78, height: 78, style: { objectFit: "cover", objectPosition: "50% 22%" } })),
      h(
        "div",
        { style: { display: "flex", width: 220, marginLeft: 16, flexDirection: "column" } },
        h("div", { style: { display: "flex", width: 220, fontFamily: "Archivo Black", fontSize: 25, lineHeight: 0.98 } }, top.name),
        h("div", { style: { display: "flex", marginTop: 10, alignItems: "baseline", color: RED } }, h("span", { style: { fontSize: 25, fontWeight: 600 } }, "96%"), h("span", { style: { marginLeft: 8, fontSize: 14 } }, "Jev is sure")),
      ),
    ),
    h("div", { style: { display: "flex", position: "absolute", left: 20, top: 242, fontSize: 15, fontWeight: 600 } }, "ALL 100 FACES"),
    h("div", { style: { display: "flex", position: "absolute", right: 20, top: 242, fontSize: 15, fontWeight: 600, color: SOFT } }, "JEV’S SCORE ↑"),
    h("div", { style: { display: "flex", position: "absolute", left: 20, top: 270, alignItems: "center", color: SOFT, fontSize: 12 } }, h("span", { style: { display: "flex", width: 11, height: 11, borderRadius: 11, border: `2px solid ${RED}`, marginRight: 6 } }), "Red rings are Jev’s picks"),
    h("div", { style: { display: "flex", position: "absolute", left: 10, top: 291, color: SOFT, fontSize: 11 } }, "100%"),
    h("div", { style: { display: "flex", position: "absolute", left: 17, top: 491, color: SOFT, fontSize: 11 } }, "50%"),
    h("div", { style: { display: "flex", position: "absolute", left: 23, top: 686, color: SOFT, fontSize: 11 } }, "0%"),
    chart,
    h("div", { style: { display: "flex", position: "absolute", left: 46, top: 706, width: 309, justifyContent: "space-between", color: SOFT, fontSize: 11 } }, h("span", null, "Democrats"), h("span", null, "Other / none"), h("span", null, "Republicans")),
    h("div", { style: { display: "flex", position: "absolute", left: 46, top: 735, width: 309, justifyContent: "center", color: SOFT, fontSize: 13, fontWeight: 600 } }, "PARTY, LEFT TO RIGHT →"),
    h("div", { style: { display: "flex", position: "absolute", left: 20, right: 20, bottom: 16, paddingTop: 10, justifyContent: "space-between", borderTop: "1px solid #e6e4df", color: SOFT, fontSize: 10 } }, h("span", null, "Jev’s opinion, not fact"), h("span", null, DISPLAY_URL)),
  );

  const [archivo, geist400, geist500, geist600] = await Promise.all([
    readFile(path.join(ROOT, "node_modules/@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff")),
    readFile(path.join(ROOT, "node_modules/@fontsource/geist-sans/files/geist-sans-latin-400-normal.woff")),
    readFile(path.join(ROOT, "node_modules/@fontsource/geist-sans/files/geist-sans-latin-500-normal.woff")),
    readFile(path.join(ROOT, "node_modules/@fontsource/geist-sans/files/geist-sans-latin-600-normal.woff")),
  ]);
  const response = new ImageResponse(root, {
    width: 375,
    height: 812,
    fonts: [
      { name: "Archivo Black", data: archivo, weight: 400, style: "normal" },
      { name: "Geist", data: geist400, weight: 400, style: "normal" },
      { name: "Geist", data: geist500, weight: 500, style: "normal" },
      { name: "Geist", data: geist600, weight: 600, style: "normal" },
    ],
  });
  await writeFile(path.join(OUT, "scatter-mobile.png"), Buffer.from(await response.arrayBuffer()));
}

async function renderShareCard() {
  process.env.SCATTER_FIXTURE = "1";
  const imported = await import(pathToFileURL(path.join(ROOT, ".next/server/app/og/route.js")));
  const compiled = imported.routeModule ? imported : imported.default;
  await compiled.routeModule.ensureUserland();
  const response = await compiled.routeModule.userland.GET(new Request("http://localhost:3217/og?fixture=1"));
  if (!response.ok) throw new Error(`Share card returned ${response.status}`);
  await sharp(Buffer.from(await response.arrayBuffer())).png().toFile(path.join(OUT, "share-card.png"));
}

async function main() {
  await mkdir(OUT, { recursive: true });
  await Promise.all([renderMobile(), renderShareCard()]);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

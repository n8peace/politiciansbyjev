import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canScatter, placeScatterLabels, scatter } from "../lib/scatter.ts";
import { isScatterFixture, scatterFixture } from "../lib/scatter-fixture.ts";
import { verdictFor } from "../lib/verdict.ts";

test("plots every face once in its party group without overlap", () => {
  const parties = {};
  const scores = {};
  for (let i = 0; i < 100; i++) {
    const id = `person-${i}`;
    parties[id] = i < 42 ? "D" : i < 84 ? "R" : "None";
    scores[id] = i % 8 === 0 ? 0.9 : 0.1;
  }
  for (const [width, height, size] of [[320, 330, 13], [600, 450, 20]]) {
    const dots = scatter(scores, parties, { width, height, size });
    assert.equal(dots.length, 100);
    assert.deepEqual(dots, scatter(scores, parties, { width, height, size }));
    assert.equal(new Set(dots.map((d) => d.id)).size, 100);
    for (const dot of dots) {
      assert.ok(dot.x >= size / 2 && dot.x <= width - size / 2);
      assert.ok(dot.y >= size / 2 && dot.y <= height - size / 2);
      if (parties[dot.id] === "D") assert.ok(dot.x < width * 0.4);
      if (parties[dot.id] === "R") assert.ok(dot.x > width * 0.6);
    }
    for (let i = 0; i < dots.length; i++) {
      for (let j = i + 1; j < dots.length; j++) {
        assert.ok(Math.hypot(dots[i].x - dots[j].x, dots[i].y - dots[j].y) >= size);
      }
    }
  }
});

test("the real roster fits a narrow phone even when scores tie", () => {
  const roster = JSON.parse(readFileSync(new URL("../data/politicians.json", import.meta.url), "utf8"));
  const parties = Object.fromEntries(roster.map((p) => [p.id, p.party]));
  const scores = Object.fromEntries(roster.map((p) => [p.id, 0.1]));
  assert.equal(scatter(scores, parties, { width: 250, height: 330, size: 13 }).length, 100);
});

test("sensitive answers never expose a full chart", () => {
  const scores = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`person-${i}`, 0.5]));
  assert.equal(canScatter(scores, "normal"), true);
  assert.equal(canScatter(scores, "strict"), false);
  assert.equal(canScatter(scores, "out"), false);
});

test("the development fixture covers the real roster without an AI answer", () => {
  const roster = JSON.parse(readFileSync(new URL("../data/politicians.json", import.meta.url), "utf8"));
  const fixture = scatterFixture(roster);
  assert.equal(isScatterFixture("1", "development"), true);
  assert.equal(isScatterFixture("1", "production", false), false);
  assert.equal(isScatterFixture("1", "production", true), true);
  assert.equal(Object.keys(fixture.scores).length, 100);
  assert.deepEqual(new Set(Object.keys(fixture.scores)), new Set(roster.map((p) => p.id)));
  assert.ok(Object.values(fixture.scores).every((score) => score >= 0 && score <= 1));
  assert.equal(Math.max(...Object.values(fixture.scores)), fixture.scores["abraham-lincoln"]);
});

test("mobile and share cards scale the same fixture positions", () => {
  const roster = JSON.parse(readFileSync(new URL("../data/politicians.json", import.meta.url), "utf8"));
  const parties = Object.fromEntries(roster.map((p) => [p.id, p.party]));
  const { scores } = scatterFixture(roster);
  const mobile = scatter(scores, parties, { width: 309, height: 400, size: 13 });
  const share = new Map(scatter(scores, parties, { width: 600, height: 450, size: 20 }).map((dot) => [dot.id, dot]));

  for (const dot of mobile) {
    const other = share.get(dot.id);
    assert.ok(other);
    assert.ok(Math.abs((dot.x - 6.5) / 296 - (other.x - 10) / 580) < 1e-12, dot.id);
    assert.ok(Math.abs((dot.y - 6.5) / 387 - (other.y - 10) / 430) < 1e-12, dot.id);
  }
});

test("fixture labels never cover a face or each other at supported widths", () => {
  const roster = JSON.parse(readFileSync(new URL("../data/politicians.json", import.meta.url), "utf8"));
  const byId = new Map(roster.map((person) => [person.id, person]));
  const parties = Object.fromEntries(roster.map((person) => [person.id, person.party]));
  const fixture = scatterFixture(roster);
  const picks = verdictFor(fixture.scores, fixture.mode).ids;
  const featured = picks.slice(0, 3);

  for (const viewportWidth of [375, 390, 768, 1024]) {
    const narrow = viewportWidth < 640;
    const width = Math.min(viewportWidth, 768) - 76;
    const height = narrow ? 330 : 360;
    const size = narrow ? 13 : 18;
    const faceSize = narrow ? 30 : 38;
    const fontSize = narrow ? 9 : 11;
    const dots = scatter(fixture.scores, parties, { width, height, size });
    const circles = dots.map((dot) => ({
      ...dot,
      radius: featured.includes(dot.id) ? faceSize / 2 + 3 : picks.includes(dot.id) ? size / 2 + 2 : size / 2,
    }));
    const boxes = placeScatterLabels(
      circles,
      featured.map((id) => ({ id, text: byId.get(id).name, fontSize })),
      { width, height, overflow: { top: 12, right: 16, bottom: 16, left: 44 } },
    );
    assert.equal(boxes.length, featured.length, `all featured labels fit at ${viewportWidth}px`);

    for (const box of boxes) {
      for (const circle of circles) {
        const closestX = Math.max(box.x, Math.min(circle.x, box.x + box.width));
        const closestY = Math.max(box.y, Math.min(circle.y, box.y + box.height));
        assert.ok(
          Math.hypot(circle.x - closestX, circle.y - closestY) >= circle.radius,
          `${byId.get(box.id).name} label intersects ${byId.get(circle.id).name} at ${viewportWidth}px`,
        );
      }
    }

    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        assert.ok(
          a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
          `${byId.get(a.id).name} label intersects ${byId.get(b.id).name} label at ${viewportWidth}px`,
        );
      }
    }
  }
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canScatter, scatter } from "../lib/scatter.ts";
import { isScatterFixture, scatterFixture } from "../lib/scatter-fixture.ts";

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

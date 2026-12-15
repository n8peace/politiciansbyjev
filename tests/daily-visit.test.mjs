import assert from "node:assert/strict";
import test from "node:test";
import { countDailyVisit } from "../lib/daily-visit.ts";

class FakeStorage {
  values = new Map();

  getItem(key) {
    return this.values.get(key) ?? null;
  }

  setItem(key, value) {
    this.values.set(key, value);
  }
}

test("counts a new visit once per local day, then a returning visit later", () => {
  const storage = new FakeStorage();
  const vaCalls = [];
  const va = (...args) => vaCalls.push(args);
  const send = (name) => va("event", { name });

  countDailyVisit("www.natepeace.com", "/games/politicians-by-jev", storage, send, "2026-12-15");
  assert.deepEqual(vaCalls, [["event", { name: "Daily visit new" }]]);
  assert.equal(storage.getItem("bi-last-visit"), "2026-12-15");

  countDailyVisit("www.natepeace.com", "/games/politicians-by-jev/play", storage, send, "2026-12-15");
  assert.deepEqual(vaCalls, [["event", { name: "Daily visit new" }]]);

  countDailyVisit("natepeace.com", "/games/politicians-by-jev", storage, send, "2026-12-16");
  assert.deepEqual(vaCalls, [
    ["event", { name: "Daily visit new" }],
    ["event", { name: "Daily visit returning" }],
  ]);
  assert.equal(storage.getItem("bi-last-visit"), "2026-12-16");
});

test("does not count visits outside the production hosts and path", () => {
  const storage = new FakeStorage();
  const vaCalls = [];
  const send = (name) => vaCalls.push(["event", { name }]);

  countDailyVisit("localhost", "/games/politicians-by-jev", storage, send, "2026-12-15");
  countDailyVisit("politiciansbyjev.vercel.app", "/games/politicians-by-jev", storage, send, "2026-12-15");
  countDailyVisit("www.natepeace.com", "/privacy", storage, send, "2026-12-15");

  assert.deepEqual(vaCalls, []);
  assert.equal(storage.getItem("bi-last-visit"), null);
});

test("blocked local storage does not throw or send", () => {
  const storage = {
    getItem() {
      throw new Error("blocked");
    },
    setItem() {
      throw new Error("blocked");
    },
  };
  const vaCalls = [];

  assert.doesNotThrow(() => {
    countDailyVisit(
      "www.natepeace.com",
      "/games/politicians-by-jev",
      storage,
      (name) => vaCalls.push(["event", { name }]),
      "2026-12-15",
    );
  });
  assert.deepEqual(vaCalls, []);
});

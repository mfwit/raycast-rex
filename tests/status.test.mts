import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cleanTitle,
  countByState,
  detailLine,
  normalizeState,
  pickRecord,
  relativeAge,
  rowTitle,
  sortAgents,
  stateLabel,
  toAgentPane,
  type AgentPane,
} from "../src/lib/status.ts";

const pane = { blockId: "b1", sessionId: "s1", sessionLabel: "Work", windowId: "w1" };
const agent = (over: Partial<AgentPane>): AgentPane => ({ ...pane, state: "idle", updatedAt: 0, ...over });

describe("normalizeState", () => {
  it("keeps known states", () => assert.equal(normalizeState("blocked"), "blocked"));
  it("treats unknown or missing states as idle", () => {
    assert.equal(normalizeState("thinking"), "idle");
    assert.equal(normalizeState(undefined), "idle");
  });
});

describe("pickRecord", () => {
  it("returns undefined for no records", () => assert.equal(pickRecord([]), undefined));
  it("prefers the most urgent record", () => {
    const picked = pickRecord([
      { state: "working", updated_at: "2026-12-17T10:00:00Z" },
      { id: "build/test", state: "blocked", updated_at: "2026-12-17T09:00:00Z" },
    ]);
    assert.equal(picked?.state, "blocked");
  });
  it("breaks ties with the newest record", () => {
    const picked = pickRecord([
      { id: "a", state: "working", updated_at: "2026-12-17T09:00:00Z" },
      { id: "b", state: "working", updated_at: "2026-12-17T10:00:00Z" },
    ]);
    assert.equal(picked?.id, "b");
  });
});

describe("toAgentPane", () => {
  it("returns undefined when the pane reports nothing", () => assert.equal(toAgentPane(pane, []), undefined));
  it("maps a record onto the pane", () => {
    const result = toAgentPane(pane, [
      { state: "working", app: "codex", msg: " Running tests ", progress: 40, updated_at: "2026-12-17T10:00:00Z" },
    ]);
    assert.equal(result?.state, "working");
    assert.equal(result?.app, "codex");
    assert.equal(result?.msg, "Running tests");
    assert.equal(result?.progress, 40);
    assert.equal(result?.updatedAt, Date.parse("2026-12-17T10:00:00Z"));
  });
  it("keeps the blocked kind only for blocked panes", () => {
    const blocked = toAgentPane(pane, [{ state: "blocked", kind: "permission", updated_at: "2026-12-17T10:00:00Z" }]);
    const working = toAgentPane(pane, [{ state: "working", kind: "permission", updated_at: "2026-12-17T10:00:00Z" }]);
    assert.equal(blocked?.kind, "permission");
    assert.equal(working?.kind, undefined);
  });
  it("drops progress outside 0 to 100 and tolerates a bad timestamp", () => {
    const result = toAgentPane(pane, [{ state: "working", progress: 255, updated_at: "not a date" }]);
    assert.equal(result?.progress, undefined);
    assert.equal(result?.updatedAt, 0);
  });
});

describe("sortAgents", () => {
  it("orders by urgency, then most recent first, without mutating the input", () => {
    const input = [
      agent({ blockId: "idle", state: "idle", updatedAt: 500 }),
      agent({ blockId: "old-work", state: "working", updatedAt: 100 }),
      agent({ blockId: "done", state: "done", updatedAt: 900 }),
      agent({ blockId: "blocked", state: "blocked", updatedAt: 1 }),
      agent({ blockId: "new-work", state: "working", updatedAt: 200 }),
      agent({ blockId: "error", state: "error", updatedAt: 1 }),
    ];
    const sorted = sortAgents(input).map((a) => a.blockId);
    assert.deepEqual(sorted, ["blocked", "error", "new-work", "old-work", "done", "idle"]);
    assert.equal(input[0].blockId, "idle");
  });
});

describe("countByState", () => {
  it("counts each state and the total", () => {
    const counts = countByState([
      agent({ state: "working" }),
      agent({ state: "working" }),
      agent({ state: "blocked" }),
    ]);
    assert.deepEqual(counts, { blocked: 1, error: 0, working: 2, done: 0, idle: 0, total: 3 });
  });
});

describe("relativeAge", () => {
  const now = Date.parse("2026-12-17T12:00:00Z");
  it("formats seconds, minutes, hours and days", () => {
    assert.equal(relativeAge(now - 30_000, now), "now");
    assert.equal(relativeAge(now - 5 * 60_000, now), "5m");
    assert.equal(relativeAge(now - 3 * 3_600_000, now), "3h");
    assert.equal(relativeAge(now - 2 * 86_400_000, now), "2d");
  });
  it("handles a missing time and a clock that runs ahead", () => {
    assert.equal(relativeAge(0, now), "");
    assert.equal(relativeAge(now + 60_000, now), "now");
  });
});

describe("stateLabel", () => {
  it("describes what a blocked pane is waiting for", () => {
    assert.equal(stateLabel({ state: "blocked", kind: "permission" }), "Needs permission");
    assert.equal(stateLabel({ state: "blocked", kind: "something-new" }), "Needs you");
    assert.equal(stateLabel({ state: "blocked" }), "Needs you");
  });
  it("shows progress when a working pane reports it", () => {
    assert.equal(stateLabel({ state: "working" }), "Working");
    assert.equal(stateLabel({ state: "working", progress: 0 }), "Working 0%");
  });
  it("labels the remaining states", () => {
    assert.equal(stateLabel({ state: "done" }), "Done");
    assert.equal(stateLabel({ state: "idle" }), "Idle");
    assert.equal(stateLabel({ state: "error" }), "Error");
  });
});

describe("detailLine", () => {
  it("prefers the message, then the pane title, then the program", () => {
    assert.equal(detailLine({ msg: "Running", paneTitle: "Fix bug", app: "codex" }), "Running");
    assert.equal(detailLine({ paneTitle: "Fix bug", app: "codex" }), "Fix bug");
    assert.equal(detailLine({ app: "codex" }), "codex");
    assert.equal(detailLine({}), "");
  });
});

describe("cleanTitle", () => {
  it("drops a leading spinner or marker", () => {
    assert.equal(cleanTitle("[ . ] Action Required | Design"), "Action Required | Design");
    assert.equal(cleanTitle("[ ! ] Action Required"), "Action Required");
    assert.equal(cleanTitle("✳ Aerospace config cleanup"), "Aerospace config cleanup");
  });
  it("leaves ordinary titles alone", () => {
    assert.equal(cleanTitle("NetSuite SDF"), "NetSuite SDF");
    assert.equal(cleanTitle("[WIP] Fix login"), "[WIP] Fix login");
    assert.equal(cleanTitle("`origin` fetched"), "`origin` fetched");
  });
});

describe("rowTitle", () => {
  it("joins the session and the cleaned detail", () => {
    assert.equal(rowTitle({ sessionLabel: "BPTC", paneTitle: "[ . ] Action Required" }), "BPTC · Action Required");
  });
  it("falls back to the session alone", () => {
    assert.equal(rowTitle({ sessionLabel: "BPTC" }), "BPTC");
  });
});

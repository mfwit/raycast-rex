// Pure helpers for Rex program-status records. No Raycast or Node imports, so they can be unit-tested directly.

export type AgentState = "blocked" | "error" | "working" | "done" | "idle";

/** One record from a terminal block's `program_status` method. */
export type StatusRecord = {
  id?: string;
  state: string;
  kind?: string;
  progress?: number | null;
  app?: string;
  effective_app?: string;
  title?: string;
  msg?: string;
  updated_at: string;
};

/** A pane whose program has reported a status. */
export type AgentPane = {
  blockId: string;
  sessionId: string;
  sessionLabel: string;
  windowId: string;
  paneTitle?: string;
  state: AgentState;
  kind?: string;
  app?: string;
  msg?: string;
  progress?: number;
  updatedAt: number;
};

export type Counts = Record<AgentState, number> & { total: number };

/** Most urgent first. */
export const STATE_ORDER: AgentState[] = ["blocked", "error", "working", "done", "idle"];

const KNOWN = new Set<string>(STATE_ORDER);

/** Rex says to treat a state you don't know as idle. */
export function normalizeState(state: string | undefined): AgentState {
  return state && KNOWN.has(state) ? (state as AgentState) : "idle";
}

function parseTime(value: string): number {
  const t = Date.parse(value);
  return Number.isNaN(t) ? 0 : t;
}

/** A pane can hold several records (a parent and its children). Pick the most urgent, then the newest. */
export function pickRecord(records: StatusRecord[]): StatusRecord | undefined {
  let best: StatusRecord | undefined;
  for (const record of records) {
    if (!best) {
      best = record;
      continue;
    }
    const a = STATE_ORDER.indexOf(normalizeState(record.state));
    const b = STATE_ORDER.indexOf(normalizeState(best.state));
    if (a < b || (a === b && parseTime(record.updated_at) > parseTime(best.updated_at))) best = record;
  }
  return best;
}

export function toAgentPane(
  pane: Pick<AgentPane, "blockId" | "sessionId" | "sessionLabel" | "windowId" | "paneTitle">,
  records: StatusRecord[],
): AgentPane | undefined {
  const record = pickRecord(records);
  if (!record) return undefined;
  const state = normalizeState(record.state);
  const hasProgress = typeof record.progress === "number" && record.progress >= 0 && record.progress <= 100;
  return {
    ...pane,
    state,
    kind: state === "blocked" ? record.kind : undefined,
    app: record.effective_app || record.app || undefined,
    msg: record.msg?.trim() || record.title?.trim() || undefined,
    progress: hasProgress ? (record.progress as number) : undefined,
    updatedAt: parseTime(record.updated_at),
  };
}

/** Most urgent state first; within a state, most recently updated first. */
export function sortAgents(agents: AgentPane[]): AgentPane[] {
  return [...agents].sort(
    (a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) || b.updatedAt - a.updatedAt,
  );
}

export function countByState(agents: AgentPane[]): Counts {
  const counts: Counts = { blocked: 0, error: 0, working: 0, done: 0, idle: 0, total: agents.length };
  for (const agent of agents) counts[agent.state] += 1;
  return counts;
}

/** "now", "5m", "3h", "2d" */
export function relativeAge(then: number, now: number): string {
  if (!then) return "";
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 60) return "now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

const BLOCKED_KIND: Record<string, string> = {
  permission: "Needs permission",
  question: "Has a question",
  auth: "Needs sign-in",
};

export function stateLabel(agent: Pick<AgentPane, "state" | "kind" | "progress">): string {
  switch (agent.state) {
    case "blocked":
      return (agent.kind && BLOCKED_KIND[agent.kind]) || "Needs you";
    case "error":
      return "Error";
    case "working":
      return agent.progress === undefined ? "Working" : `Working ${agent.progress}%`;
    case "done":
      return "Done";
    default:
      return "Idle";
  }
}

/** The line under the session name: what the program says, else the pane's title, else the program's name. */
export function detailLine(agent: Pick<AgentPane, "msg" | "paneTitle" | "app">): string {
  return agent.msg || agent.paneTitle || agent.app || "";
}

/** Drop the spinner or marker some programs put in front of a terminal title, such as "[ . ] " or "✳ ". */
export function cleanTitle(text: string): string {
  return text
    .replace(/^\s*\[[^\]\p{L}\p{N}]{0,3}\]\s*/u, "")
    .replace(/^[^\p{L}\p{N}"'`([]+/u, "")
    .trim();
}

/** One line for a narrow row: the session, then what the pane is doing. Long text is cut at the end, not the start. */
export function rowTitle(agent: Pick<AgentPane, "sessionLabel" | "msg" | "paneTitle" | "app">): string {
  const detail = cleanTitle(detailLine(agent));
  return detail ? `${agent.sessionLabel} · ${detail}` : agent.sessionLabel;
}

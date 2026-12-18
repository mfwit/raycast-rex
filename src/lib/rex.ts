import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { closeMainWindow, getPreferenceValues, showHUD } from "@raycast/api";
import { AgentPane, StatusRecord, toAgentPane } from "./status";

const execFileAsync = promisify(execFile);

const REX_BUNDLE_ID = "com.superlogical.rex";
const TERMINAL_CREATOR = "com.superlogical.terminal";
const CONCURRENCY = 12;

export type Snapshot = {
  sessions: number;
  windows: number;
  panes: number;
  agents: AgentPane[];
};

type Session = { session_id: string; label?: string };
type Block = { block_id: string; label?: string; creator_name?: string };
type SessionView = {
  windows?: { window_id: string; label?: string; layers?: { blocks?: Block[] }[] }[];
};
type Client = { client_id: string; info?: { kind?: string }; connection_state?: string };

export class RexNotFoundError extends Error {
  constructor() {
    super("Couldn't find the rex CLI. Set its path in the extension's preferences.");
  }
}

function rexPath(): string {
  const { rexPath: configured } = getPreferenceValues<{ rexPath?: string }>();
  if (configured?.trim()) return configured.trim().replace(/^~(?=\/)/, homedir());
  const candidates = [
    join(
      homedir(),
      "Library/Application Support/com.superlogical.rex/RexServer/Versions/Current/Rex Server.app/Contents/MacOS/rex",
    ),
    "/opt/homebrew/bin/rex",
    "/usr/local/bin/rex",
    join(homedir(), ".local/bin/rex"),
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new RexNotFoundError();
  return found;
}

/** Run rex and parse its JSON output. Never starts a server that isn't already running. */
async function rex<T>(args: string[]): Promise<T> {
  const { stdout } = await execFileAsync(rexPath(), ["--autostart=false", "--timeout", "5s", ...args], {
    timeout: 8000,
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(stdout) as T;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Every session, window and pane on the local Rex server, with the status each pane's program reports. */
export async function fetchSnapshot(): Promise<Snapshot> {
  const { sessions } = await rex<{ sessions: Session[] }>(["ls", "--json"]);

  const views = await mapLimit(sessions, CONCURRENCY, async (session) => {
    try {
      return await rex<SessionView>(["api", "call", "-s", session.session_id, "session.view"]);
    } catch {
      return {} as SessionView; // the session closed between the two calls
    }
  });

  const panes: { session: Session; windowId: string; block: Block }[] = [];
  let windows = 0;
  views.forEach((view, i) => {
    for (const window of view.windows ?? []) {
      windows += 1;
      for (const layer of window.layers ?? []) {
        for (const block of layer.blocks ?? []) {
          panes.push({ session: sessions[i], windowId: window.window_id, block });
        }
      }
    }
  });

  const agents = await mapLimit(panes, CONCURRENCY, async ({ session, windowId, block }) => {
    if (block.creator_name !== TERMINAL_CREATOR) return undefined;
    const call = <T>(method: string) =>
      rex<T>(["block", "call", "-s", session.session_id, "-b", block.block_id, method]);
    try {
      const { records } = await call<{ records: StatusRecord[] }>("program_status");
      if (!records?.length) return undefined;
      const title = await call<{ title?: string }>("title").catch(() => ({ title: undefined }));
      return toAgentPane(
        {
          blockId: block.block_id,
          sessionId: session.session_id,
          sessionLabel: session.label || "Untitled session",
          windowId,
          paneTitle: title.title?.trim() || undefined,
        },
        records,
      );
    } catch {
      return undefined; // the pane closed, or isn't a terminal that reports status
    }
  });

  return {
    sessions: sessions.length,
    windows,
    panes: panes.length,
    agents: agents.filter((agent): agent is AgentPane => agent !== undefined),
  };
}

/** Show the pane in the Rex app: switch to its session and window, focus it, and bring Rex forward. */
export async function goToPane(pane: Pick<AgentPane, "sessionId" | "windowId" | "blockId">): Promise<void> {
  try {
    const { clients } = await rex<{ clients: Client[] }>(["client", "ls", "--json"]);
    const app = clients.find((client) => client.info?.kind === "app" && client.connection_state === "connected");
    if (app) {
      await execFileAsync(
        rexPath(),
        [
          "--autostart=false",
          "-C",
          app.client_id,
          "do",
          "session.select",
          `session_id=${pane.sessionId}`,
          `window_id=${pane.windowId}`,
        ],
        { timeout: 8000 },
      );
    }
  } catch {
    // Selecting the session in the app is best effort; focusing the pane below still works.
  }
  await execFileAsync(rexPath(), ["--autostart=false", "focus", "-s", pane.sessionId, pane.blockId], {
    timeout: 8000,
  });
  await openRex();
}

/** The action behind "Go to Pane": get Raycast out of the way, then show the pane in Rex. */
export async function jumpToPane(pane: Pick<AgentPane, "sessionId" | "windowId" | "blockId">): Promise<void> {
  await closeMainWindow().catch(() => undefined);
  try {
    await goToPane(pane);
  } catch (error) {
    // Raycast's window is already closed, so a toast wouldn't be seen.
    await showHUD(`Couldn't go to pane: ${errorMessage(error)}`).catch(() => undefined);
  }
}

export async function openRex(): Promise<void> {
  await execFileAsync("/usr/bin/open", ["-b", REX_BUNDLE_ID]);
}

export function errorMessage(error: unknown): string {
  if (error instanceof RexNotFoundError) return error.message;
  const text = error instanceof Error ? error.message : String(error);
  if (/ENOENT/.test(text)) return "Couldn't run the rex CLI. Check its path in the extension's preferences.";
  if (/connect|server|socket|refused|timed out|timeout/i.test(text)) return "Rex isn't running.";
  return text.split("\n")[0];
}

# Rex for Raycast

A Raycast extension that shows what the programs in your [Rex](https://www.superlogical.com/rex) terminal panes are doing, and jumps to the one that needs you. Unofficial; not affiliated with Superlogical.

It reads the status that programs such as Claude Code, Codex and Antigravity report to Rex (working, blocked, done, idle, error).

## What's in it

- **Rex Agents** (widget): panes listed most urgent first — blocked, error, working, done, idle. Click a row to switch Rex to that pane.
- **Rex Usage** (widget): how many panes need you, are working or have finished, and how many sessions are open.
- **Show Rex Agents** (command): the full searchable list, grouped by state.

## Setup

Requires Raycast 2.16 or later (widgets), Rex, and Node.

```sh
npm install
npm run dev
```

Then run **Manage Widgets** in Raycast and add the two widgets. The extension stays installed after you stop `npm run dev`.

The `rex` CLI is found automatically in Rex's app-support folder and the usual bin directories. If yours is elsewhere, set **Rex CLI Path** in the extension's preferences.

## Development

```sh
npm test           # unit tests for the status logic
npm run typecheck
npm run build
```

- `src/lib/status.ts`: pure sorting, counting and labelling logic (tested in `tests/`).
- `src/lib/rex.ts`: calls the `rex` CLI. It never starts a server that isn't already running.
- `src/widgets/`: the two widgets. `src/agents.tsx`: the command.

Only the local Rex server is read. Counts are a snapshot of now; Rex doesn't expose history.

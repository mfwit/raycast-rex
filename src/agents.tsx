import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { stateIcon } from "./lib/appearance";
import { errorMessage, fetchSnapshot, jumpToPane, openRex } from "./lib/rex";
import { AgentState, detailLine, relativeAge, sortAgents, STATE_ORDER, stateLabel } from "./lib/status";

const SECTION_TITLE: Record<AgentState, string> = {
  blocked: "Needs You",
  error: "Error",
  working: "Working",
  done: "Done",
  idle: "Idle",
};

export default function Agents() {
  const { data, isLoading, error, revalidate } = usePromise(fetchSnapshot);
  const agents = sortAgents(data?.agents ?? []);
  const now = Date.now();

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Search panes by session, title or program">
      {STATE_ORDER.map((state) => (
        <List.Section key={state} title={SECTION_TITLE[state]}>
          {agents
            .filter((agent) => agent.state === state)
            .map((agent) => (
              <List.Item
                key={agent.blockId}
                icon={stateIcon(agent.state)}
                title={agent.sessionLabel}
                subtitle={detailLine(agent)}
                keywords={[agent.app, agent.paneTitle, agent.msg].filter((k): k is string => Boolean(k))}
                accessories={[
                  ...(agent.app ? [{ tag: agent.app }] : []),
                  { text: stateLabel(agent) },
                  { text: relativeAge(agent.updatedAt, now), tooltip: new Date(agent.updatedAt).toLocaleString() },
                ]}
                actions={
                  <ActionPanel>
                    <Action title="Go to Pane" icon={Icon.ArrowRight} onAction={() => jumpToPane(agent)} />
                    <Action
                      title="Refresh"
                      icon={Icon.ArrowClockwise}
                      shortcut={{ modifiers: ["cmd"], key: "r" }}
                      onAction={revalidate}
                    />
                    <Action title="Open Rex" icon={Icon.Terminal} onAction={openRex} />
                  </ActionPanel>
                }
              />
            ))}
        </List.Section>
      ))}
      <List.EmptyView
        icon={Icon.Terminal}
        title={error ? errorMessage(error) : "No Panes Report a Status"}
        description={error ? undefined : "Programs such as coding agents report what they're doing to Rex"}
      />
    </List>
  );
}

import { Action, ActionPanel, getPreferenceValues, Icon, launchCommand, LaunchType, Widget } from "@raycast/api";
import { STATE_COLOR, stateIcon } from "../lib/appearance";
import { jumpToPane, openRex } from "../lib/rex";
import { relativeAge, rowTitle, sortAgents, stateLabel } from "../lib/status";
import { useSnapshot } from "../lib/use-snapshot";

const MAX_ITEMS = 12;

export default function AgentActivity() {
  const { isLoading, snapshot, error, now } = useSnapshot();
  const { showIdle } = getPreferenceValues<{ showIdle?: boolean }>();

  const agents = sortAgents(snapshot?.agents ?? [])
    .filter((agent) => showIdle !== false || (agent.state !== "idle" && agent.state !== "done"))
    .slice(0, MAX_ITEMS);

  return (
    <Widget.List
      isLoading={isLoading}
      layout={Widget.List.Layout.Rows}
      actions={
        <ActionPanel>
          <Action
            title="Show All Rex Agents"
            icon={Icon.List}
            onAction={() => launchCommand({ name: "agents", type: LaunchType.UserInitiated })}
          />
          <Action title="Open Rex" icon={Icon.Terminal} onAction={openRex} />
        </ActionPanel>
      }
    >
      {agents.map((agent) => {
        const age = relativeAge(agent.updatedAt, now);
        const label = stateLabel(agent);
        // The icon shows the state. The right side is only used when a working program reports its progress.
        const short = agent.state === "working" && agent.progress !== undefined ? `${agent.progress}%` : "";
        const tooltip = [
          label,
          age && agent.state !== "working" ? (age === "now" ? "just now" : `${age} ago`) : "",
          agent.app,
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <Widget.List.Item
            key={agent.blockId}
            id={agent.blockId}
            icon={{ value: stateIcon(agent.state), tooltip }}
            title={rowTitle(agent)}
            accessories={short ? [{ text: { value: short, color: STATE_COLOR[agent.state] }, tooltip }] : []}
            actions={
              <ActionPanel>
                <Action title="Go to Pane" icon={Icon.ArrowRight} onAction={() => jumpToPane(agent)} />
                <Action
                  title="Show All Rex Agents"
                  icon={Icon.List}
                  onAction={() => launchCommand({ name: "agents", type: LaunchType.UserInitiated })}
                />
              </ActionPanel>
            }
          />
        );
      })}
      <Widget.EmptyState
        title={error ?? "No Active Panes"}
        subtitle={error ? undefined : "Programs that report a status in Rex show up here"}
      />
    </Widget.List>
  );
}

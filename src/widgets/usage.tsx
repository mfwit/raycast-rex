import { Action, ActionPanel, Icon, launchCommand, LaunchType, Widget } from "@raycast/api";
import { STATE_COLOR } from "../lib/appearance";
import { openRex } from "../lib/rex";
import { countByState } from "../lib/status";
import { useSnapshot } from "../lib/use-snapshot";

export default function Usage() {
  const { isLoading, snapshot, error } = useSnapshot();
  const counts = countByState(snapshot?.agents ?? []);
  const share = (n: number) => (counts.total > 0 ? n / counts.total : 0);
  const needsYou = counts.blocked + counts.error;

  return (
    <Widget.Stats
      isLoading={isLoading}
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
      {snapshot && (
        <>
          <Widget.Stats.Item
            title="Need You"
            value={String(needsYou)}
            fraction={share(needsYou)}
            color={STATE_COLOR.blocked}
            tooltip={`${counts.blocked} blocked, ${counts.error} with an error`}
          />
          <Widget.Stats.Item
            title="Working"
            value={String(counts.working)}
            fraction={share(counts.working)}
            color={STATE_COLOR.working}
            tooltip={`${counts.working} of ${counts.total} panes that report a status`}
          />
          <Widget.Stats.Item
            title="Finished"
            value={String(counts.done)}
            fraction={share(counts.done)}
            color={STATE_COLOR.done}
            tooltip={`${counts.done} done, ${counts.idle} idle`}
          />
          <Widget.Stats.Item
            title="Sessions"
            value={String(snapshot.sessions)}
            tooltip={`${snapshot.windows} windows, ${snapshot.panes} panes`}
          />
        </>
      )}
      <Widget.EmptyState title={error ?? "No Rex Data"} />
    </Widget.Stats>
  );
}

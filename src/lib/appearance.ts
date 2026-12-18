import { Color, Icon, Image } from "@raycast/api";
import { AgentState } from "./status";

export const STATE_COLOR: Record<AgentState, Color> = {
  blocked: Color.Orange,
  error: Color.Red,
  working: Color.Blue,
  done: Color.Green,
  idle: Color.SecondaryText,
};

const STATE_ICON: Record<AgentState, Icon> = {
  blocked: Icon.Bell,
  error: Icon.XMarkCircle,
  working: Icon.CircleProgress50,
  done: Icon.CheckCircle,
  idle: Icon.Circle,
};

export function stateIcon(state: AgentState): Image.ImageLike {
  return { source: STATE_ICON[state], tintColor: STATE_COLOR[state] };
}

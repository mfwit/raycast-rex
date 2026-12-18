import { useEffect, useState } from "react";
import { errorMessage, fetchSnapshot, Snapshot } from "./rex";

const REFRESH_MS = 5000;

export type SnapshotState = { isLoading: boolean; snapshot?: Snapshot; error?: string; now: number };

/**
 * Load the Rex snapshot, then keep it fresh while the widget is on screen.
 * `isLoading` turns false after the first attempt whether it worked or not, so a widget run always completes.
 */
export function useSnapshot(): SnapshotState {
  const [state, setState] = useState<SnapshotState>({ isLoading: true, now: Date.now() });

  useEffect(() => {
    let cancelled = false;
    let running = false;

    const load = async () => {
      if (running) return;
      running = true;
      try {
        const snapshot = await fetchSnapshot();
        if (!cancelled) setState({ isLoading: false, snapshot, now: Date.now() });
      } catch (error) {
        if (!cancelled) setState({ isLoading: false, error: errorMessage(error), now: Date.now() });
      } finally {
        running = false;
      }
    };

    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  return state;
}

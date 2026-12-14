import type { Division, Kind } from "../../shared/types.ts";

/**
 * Division colors, assigned in the order the host listed the divisions.
 * Red and gold are missing on purpose: they belong to friction and promise.
 */
export const DIVISION_COLORS = [
  "#4CC9FF", // sky
  "#FF9A3D", // amber
  "#B48CFF", // violet
  "#3FE08A", // green
  "#FF74C8", // pink
  "#4F7DFF", // cobalt
  "#4FE3D0", // teal
  "#C9F04F", // lime
  "#9DA8FF", // periwinkle
  "#D7DEE8", // silver
] as const;

export function divisionColor(index: number): string {
  return DIVISION_COLORS[index % DIVISION_COLORS.length];
}

export function colorOf(divisions: Division[], id: string): string {
  const index = divisions.findIndex((d) => d.id === id);
  return divisionColor(Math.max(index, 0));
}

export function nameOf(divisions: Division[], id: string): string {
  return divisions.find((d) => d.id === id)?.name ?? "Unknown";
}

export const KIND_COLOR: Record<Kind, string> = {
  kudos: "#8AF3D2",
  friction: "#FF5468",
  promise: "#FFD166",
};

export interface KindCopy {
  label: string;
  plural: string;
  /** Shown on the phone when choosing what to send. */
  prompt: string;
  placeholder: string;
  /** One-line meaning for the legend. */
  meaning: string;
}

export const KIND_COPY: Record<Kind, KindCopy> = {
  kudos: {
    label: "Kudos",
    plural: "kudos",
    prompt: "Something that worked between us",
    placeholder: "Thank you for…",
    meaning: "What worked between two teams",
  },
  friction: {
    label: "Friction",
    plural: "friction",
    prompt: "Something that got stuck between us",
    placeholder: "It slowed us down when…",
    meaning: "What got stuck between two teams",
  },
  promise: {
    label: "Promise",
    plural: "promises",
    prompt: "A commitment for next year",
    placeholder: "Next year, we will…",
    meaning: "A commitment for next year",
  },
};

import { ChartBlockData } from "../types";
import { ChartData } from "../functions/chartData";

/** Tooltip content and where to show it (relative to the chart box). */
export interface ChartHover {
  x: number;
  y: number;
  title: string;
  rows: { color: string; label: string; value: string }[];
}

export interface ChartBodyProps {
  data: ChartData;
  config: ChartBlockData;
  width: number;
  height: number;
  onHover: (hover: ChartHover | null) => void;
}

export const FONT_SIZE = 11;
export const LABEL_GAP = 6;

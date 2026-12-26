/** 표지에 놓는 그림. 스타일마다 하나씩, 도형으로만 그려 파워포인트에서도 고칠 수 있다. */
import type { TLook } from "../looks";
import { box, disc, PAGE, path, rect, ring, shade, shape, TPart, TPoint } from "./deckShapes";

/** 겹겹이 물러나는 산줄기 하나. tops는 왼쪽부터 봉우리와 골의 높이 */
export const ridge = (top: number, height: number, tops: number[], fill: unknown): TPart => {
  const step = PAGE.w / (tops.length - 1);
  const points: TPoint[] = [["M", [0, height]], ["L", [0, tops[0]]]];
  tops.slice(1).forEach((y, i) => points.push(["C", [step * (i + 0.45), tops[i], step * (i + 0.55), y, step * (i + 1), y]]));
  points.push(["L", [PAGE.w, height]], ["Z", []]);
  return path(0, top, PAGE.w, height, points, fill);
};

/** 연꽃 띠: 겹친 반원이 이어진다 */
const lotus = (y: number, r: number, colors: readonly string[], paper: string): TPart[] =>
  Array.from({ length: Math.ceil(PAGE.w / (r * 2)) }, (_, i) => r + i * r * 2).flatMap((x, i) => [
    disc(x, y, r, colors[i % 2]),
    disc(x, y, r * 0.78, paper),
    disc(x, y, r * 0.62, colors[2]),
    disc(x, y, r * 0.34, i % 2 ? colors[0] : colors[3]),
  ]);

/** 달항아리 */
const moonJar = (cx: number, cy: number, size: number, look: TLook): TPart[] => {
  const [w, h] = [size, size * 1.02];
  const [x, y] = [cx - w / 2, cy - h / 2];
  const neck = w * 0.21;
  const foot = w * 0.17;
  const mid = w / 2;
  const body: TPoint[] = [
    ["M", [mid - neck, 0]],
    ["L", [mid + neck, 0]],
    ["L", [mid + neck, h * 0.055]],
    ["C", [w * 0.93, h * 0.12, w, h * 0.34, w, h * 0.51]],
    ["C", [w, h * 0.74, w * 0.82, h * 0.93, mid + foot, h * 0.97]],
    ["L", [mid + foot, h]],
    ["L", [mid - foot, h]],
    ["L", [mid - foot, h * 0.97]],
    ["C", [w * 0.18, h * 0.93, 0, h * 0.74, 0, h * 0.51]],
    ["C", [0, h * 0.34, w * 0.07, h * 0.12, mid - neck, h * 0.055]],
    ["Z", []],
  ];
  return [
    shape("ellipse", cx - w * 0.42, y + h * 0.955, w * 0.84, h * 0.07, "#d6dce6"),
    path(x, y, w, h, body, shade("#ffffff", "#cfd7e3", 35)),
    shape("ellipse", cx - neck * 0.94, y - h * 0.008, neck * 1.88, h * 0.026, look.art[3]),
  ];
};

export const coverArt = (look: TLook): TPart[] => {
  const [a, b, c, d] = look.art;
  switch (look.frame) {
    case "block":
      return [
        disc(1010, 180, 74, d),
        ridge(400, 320, [170, 150, 120, 40, 110, 20, 120], c),
        ridge(500, 220, [110, 60, 100, 30, 110, 60, 10], b),
        ridge(590, 130, [20, 70, 30, 90, 40, 80, 50], "#0e2347"),
      ];
    case "band":
      return [...lotus(720, 80, [a, b, c, d], look.paper), rect(0, 0, 1280, 14, a), rect(0, 14, 1280, 6, c), rect(0, 20, 1280, 6, b)];
    case "air":
      return moonJar(985, 372, 430, look);
    case "round":
      return [disc(1075, 230, 150, b), disc(900, 700, 230, c), disc(1200, 720, 290, a), disc(1010, 760, 170, d)];
    case "grid":
      return [disc(1010, 214, 236, b), rect(0, 0, 1280, 18, a), box(64, 470, 1152, 1, a, 3)];
    default:
      return [
        ridge(400, 320, [170, 110, 60, 150, 70, 130, 60], "#e2e2e2"),
        ridge(470, 250, [120, 160, 70, 140, 40, 120, 90], "#a9a9a9"),
        ridge(560, 160, [60, 30, 90, 50, 100, 20, 70], a),
        ring(1040, 210, 92, a, 13),
      ];
  }
};

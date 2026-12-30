/**
 * 발표의 그림을 그리는 펜. SVG의 선 말로 적은 그림을 파워포인트에서 고칠 수 있는 자유 도형 하나로 바꾼다.
 * 돌린 도형은 갈아입힐 때 다시 읽지 못하므로(deckRead.ts), 기울인 그림은 점을 옮겨 그린다.
 */
import { shape, TPart, TPoint } from "./deckShapes";

type TPaint = { fill?: string; line?: string; /** 줄의 굵기(px) */ width?: number; dash?: "sysDot" | "sysDash" | "dash" | "lgDash" };
/** 그림이 놓이는 자리. 원점을 x, y로 옮기고 그 둘레로 돌리고 늘린다 */
type TPlace = { x?: number; y?: number; scale?: number; turn?: number };

const PT_PER_PX = 0.75;
/** 원을 곡선 넷으로 그릴 때의 손잡이 길이 */
const ROUND = 0.5523;
/** 말마다 뒤따르는 수. O는 동그라미(가운데와 반지름), R은 네모(자리와 크기) */
const COUNTS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, Z: 0, O: 3, R: 4 };

const circle = (cx: number, cy: number, r: number): TPoint[] => {
  const k = r * ROUND;
  return [
    ["M", [cx + r, cy]],
    ["C", [cx + r, cy + k, cx + k, cy + r, cx, cy + r]],
    ["C", [cx - k, cy + r, cx - r, cy + k, cx - r, cy]],
    ["C", [cx - r, cy - k, cx - k, cy - r, cx, cy - r]],
    ["C", [cx + k, cy - r, cx + r, cy - k, cx + r, cy]],
    ["Z", []],
  ];
};
const square = (x: number, y: number, w: number, h: number): TPoint[] => [["M", [x, y]], ["L", [x + w, y]], ["L", [x + w, y + h]], ["L", [x, y + h]], ["Z", []]];

/** 선 말을 절대 자리의 점으로. 소문자는 앞 점에서 잰 자리이고, 같은 말이 이어지면 글자를 적지 않아도 된다 */
const pointsOf = (d: string): TPoint[] => {
  const words = d.match(/[a-zA-Z]|-?\d*\.?\d+/g) ?? [];
  const made: TPoint[] = [];
  let [x, y, op] = [0, 0, "M"];
  for (let at = 0; at < words.length; ) {
    if (/[a-zA-Z]/.test(words[at])) op = words[at++];
    const kind = op.toUpperCase();
    const count = COUNTS[kind];
    const read = words.slice(at, at + count).map(Number);
    at += count;
    const near = op !== kind;
    if (kind === "O") made.push(...circle(read[0], read[1], read[2]));
    else if (kind === "R") made.push(...square(read[0], read[1], read[2], read[3]));
    else if (kind === "H" || kind === "V") {
      if (kind === "H") x = read[0] + (near ? x : 0);
      else y = read[0] + (near ? y : 0);
      made.push(["L", [x, y]]);
    } else {
      const from = near ? [x, y] : [0, 0];
      const points = read.map((value, i) => value + from[i % 2]);
      made.push([kind as TPoint[0], points]);
      if (count) [x, y] = points.slice(-2);
      if (kind === "M") op = near ? "l" : "L";
    }
  }
  return made;
};

const moved = (points: TPoint[], { x = 0, y = 0, scale = 1, turn = 0 }: TPlace): TPoint[] => {
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180) * scale, Math.sin((turn * Math.PI) / 180) * scale];
  return points.map(([op, list]) => [op, list.map((_, i) => (i % 2 ? list[i - 1] * sin + list[i] * cos + y : list[i] * cos - list[i + 1] * sin + x))]);
};

const near = (value: number) => Math.round(value * 100) / 100;

/** 선 말로 적은 그림 하나 */
export const pen = (d: string, { fill, line, width = 3, dash }: TPaint, place: TPlace = {}): TPart => {
  const points = moved(pointsOf(d), place);
  const [xs, ys] = [0, 1].map((side) => points.flatMap(([, list]) => list.filter((_, i) => i % 2 === side)));
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  // 반듯한 줄도 자리의 크기가 있어야 그려진다
  const [w, h] = [Math.max(1, Math.max(...xs) - left), Math.max(1, Math.max(...ys) - top)];
  const commands = points.map(([op, list]) => ({ op, points: list.map((value, i) => near(Math.min(i % 2 ? h : w, value - (i % 2 ? top : left)))) }));
  return shape("rect", near(left), near(top), near(w), near(h), fill, {
    ...(line && { stroke: { color: line, widthPt: width * PT_PER_PX, ...(dash && { dash }) } }),
    geometry: { width: near(w), height: near(h), commands },
  });
};

/** 엔진이 도형 하나에 받는 선의 수. 넘으면 그림 대신 네모가 된다 */
export const MOST_STROKES = 128;
/** 되풀이하는 작은 조각들. 도형 하나에 다 담기지 않으면 나눠 담는다 */
export const pens = (pieces: string[], paint: TPaint): TPart[] => {
  const each = Math.floor(MOST_STROKES / Math.max(1, ...pieces.map((piece) => pointsOf(piece).length)));
  return Array.from({ length: Math.ceil(pieces.length / each) }, (_, i) => pen(pieces.slice(i * each, (i + 1) * each).join(""), paint));
};

/** 모서리를 둥글린 네모의 선 말 */
export const roundBox = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
/** 가운데를 원점으로 한 네모의 선 말. 기울여 붙이는 종이에 쓴다 */
export const sheet = (w: number, h: number) => `R${-w / 2} ${-h / 2} ${w} ${h}`;

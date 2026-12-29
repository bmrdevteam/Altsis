/**
 * 시연 화면 한 장을 캔버스에 그린다. 화면은 그리는 순서대로 적은 목록(screens.json)이라, 확대해도 글자가 흐려지지 않는다.
 * 목록의 한 줄은 [종류, 값…]이다. 종류: r 칠한 네모, h 그림자, b 테두리, t 글자, s 아이콘(svg), c·C 자르기 시작과 끝, g·G 묶음(그리지 않는다).
 */
import { drawIcon } from "./iconPaint";

export type TMark = [string, ...any[]];
export type TRect = [number, number, number, number];
/** 화면 한 장: 크기, 그리는 목록, 이름이 있는 자리(누를 곳) */
export type TScreen = { w: number; h: number; l: TMark[]; r: Record<string, TRect> };

type TGradient = { a: number; s: string[] };
type TSide = [number, string, string?] | null | 0;

export const SCREEN_FONT = '"Pretendard Variable",Pretendard,"Malgun Gothic",sans-serif';

const linear = (ctx: CanvasRenderingContext2D, [x, y, w, h]: TRect, { a, s }: TGradient) => {
  const angle = ((a - 90) * Math.PI) / 180;
  const half = (Math.abs(w * Math.cos(angle)) + Math.abs(h * Math.sin(angle))) / 2;
  const [cx, cy] = [x + w / 2, y + h / 2];
  const gradient = ctx.createLinearGradient(cx - Math.cos(angle) * half, cy - Math.sin(angle) * half, cx + Math.cos(angle) * half, cy + Math.sin(angle) * half);
  s.forEach((color, i) => gradient.addColorStop(i / (s.length - 1), color));
  return gradient;
};

const roundPath = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number[]) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
};

const box = (ctx: CanvasRenderingContext2D, [, x, y, w, h, radius, fill]: TMark) => {
  ctx.fillStyle = typeof fill === "string" ? fill : linear(ctx, [x, y, w, h], fill);
  roundPath(ctx, x, y, w, h, radius);
  ctx.fill();
};

const shadow = (ctx: CanvasRenderingContext2D, [, x, y, w, h, radius, color, dx, dy, blur, spread]: TMark) => {
  // 흐림도 밀림도 없는 그림자는 테두리로 쓴 것이다
  if (!blur && !dx && !dy) {
    ctx.fillStyle = color;
    roundPath(ctx, x - spread, y - spread, w + 2 * spread, h + 2 * spread, radius.map((r: number) => (r ? r + spread : 0)));
    ctx.fill();
    return;
  }
  ctx.save();
  // 그림자 값은 캔버스의 확대를 따르지 않아 직접 곱한다
  const { a, d } = ctx.getTransform();
  ctx.shadowColor = color;
  ctx.shadowOffsetX = dx * a;
  ctx.shadowOffsetY = dy * d;
  ctx.shadowBlur = blur * a;
  ctx.fillStyle = "#fff";
  roundPath(ctx, x - spread + 1, y - spread + 1, w + 2 * spread - 2, h + 2 * spread - 2, radius);
  ctx.fill();
  ctx.restore();
};

const border = (ctx: CanvasRenderingContext2D, [, x, y, w, h, radius, sides]: TMark) => {
  const [top, right, bottom, left] = sides as TSide[];
  if (top && [right, bottom, left].every((side) => side && side[0] === top[0] && side[1] === top[1])) {
    const half = top[0] / 2;
    ctx.lineWidth = top[0];
    ctx.strokeStyle = top[1];
    if (top[2] === "dashed") ctx.setLineDash([top[0] * 3, top[0] * 3]);
    roundPath(ctx, x + half, y + half, w - 2 * half, h - 2 * half, radius.map((r: number) => Math.max(0, r - half)));
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  const line = (side: TSide, at: (width: number) => TRect) => {
    if (!side || !side[1]) return;
    ctx.fillStyle = side[1];
    ctx.fillRect(...at(side[0]));
  };
  line(top, (n) => [x, y, w, n]);
  line(bottom, (n) => [x, y + h - n, w, n]);
  line(left, (n) => [x, y, n, h]);
  line(right, (n) => [x + w - n, y, n, h]);
};

const text = (ctx: CanvasRenderingContext2D, [, value, x, y, size, weight, color, spacing, , decoration]: TMark) => {
  // 사파리의 캔버스에는 글자 사이가 없다
  const spaced = spacing && "letterSpacing" in ctx ? (ctx as unknown as { letterSpacing: string }) : null;
  const base = y + size * 0.355;
  ctx.font = `${weight} ${size}px ${SCREEN_FONT}`;
  ctx.fillStyle = color;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  if (spaced) spaced.letterSpacing = `${spacing}px`;
  ctx.fillText(value, x, base);
  if (spaced) spaced.letterSpacing = "0px";
  if (decoration) ctx.fillRect(x, decoration === 1 ? y : base + 2, ctx.measureText(value).width, 1.2);
};

/** 줄마다 투명도가 적힌 자리 */
const ALPHA: Record<string, number> = { r: 7, h: 11, b: 7, t: 8, s: 6 };

export const paintScreen = (ctx: CanvasRenderingContext2D, screen: TScreen) => {
  screen.l.forEach((mark) => {
    const [kind] = mark;
    if (kind in ALPHA) ctx.globalAlpha = mark[ALPHA[kind]] as number;
    if (kind === "r") box(ctx, mark);
    else if (kind === "h") shadow(ctx, mark);
    else if (kind === "b") border(ctx, mark);
    else if (kind === "t") text(ctx, mark);
    else if (kind === "s") {
      const [, source, x, y, size, color] = mark;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size / 24, size / 24);
      drawIcon(ctx, source, color);
      ctx.restore();
    } else if (kind === "c") {
      ctx.save();
      roundPath(ctx, mark[1], mark[2], mark[3], mark[4], mark[5]);
      ctx.clip();
    } else if (kind === "C") ctx.restore();
  });
  ctx.globalAlpha = 1;
};

/** 장면(scenes.ts)의 한 순간을 캔버스에 그린다: 화면 상태, 카메라, 누르는 손. */
import { SCENES, TCamera, THand, TScene, TSpot } from "./scenes";
import { paintScreen, TRect, TScreen } from "./screenPaint";

export type TScreens = Record<string, TScreen>;
/** 캔버스에 보이는 자리: 배율과 가운데 */
export type TView = { zoom: number; x: number; y: number };
type TPoint = [number, number];

/** 휴대폰 화면의 폭은 이보다 좁다 */
const PHONE = 600;
const WHOLE: [number, number, number] = [576, 360, 1];
/** 채팅에서 새 말이 올라오는 칸 */
const TALK: Record<"wide" | "phone", TRect> = { wide: [336, 310, 812, 308], phone: [0, 272, 390, 508] };

/** 좁은 칸의 아래쪽에서 누르는 곳을 얼마나 크게 보이는지. 휴대폰에서 글자가 읽히는 크기 */
const LENS = 2.3;
/** 좁은 칸에서 장면이 정한 배율을 얼마나 따를지. 넓은 칸은 다가가지 않고 화면을 다 보인다(잘리면 무슨 기능인지 모른다) */
const CLOSER = 0.4;
/** 손이 없는 장면에서 크게 보일 자리 */
const LENS_REST: TPoint = [420, 440];
const LENS_EDGE = "#1f56b0";

const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const ease = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
export const smooth = (from: number, to: number, v: number) => {
  const u = clamp((v - from) / (to - from));
  return u * u * (3 - 2 * u);
};
/** 시각 순서로 적은 목록에서 지금 줄 */
const nowIn = <T extends [number, ...unknown[]]>(list: T[], time: number) => {
  let i = 0;
  while (i < list.length - 1 && time >= list[i + 1][0]) i += 1;
  return i;
};

export const isPhone = (screen: TScreen) => screen.w < PHONE;

export const ring = (ctx: CanvasRenderingContext2D, [x, y, w, h]: TRect, color: string, gap: number) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x - gap, y - gap, w + 2 * gap, h + 2 * gap, 6 + gap);
  ctx.stroke();
};

const ARROW: TPoint[] = [[0, 0], [0, 17], [4, 13.4], [6.8, 19.6], [9.4, 18.4], [6.7, 12.4], [12, 12]];
export const arrow = (ctx: CanvasRenderingContext2D, [x, y]: TPoint, size: number) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.beginPath();
  ARROW.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.shadowColor = "rgba(0,0,0,.35)";
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = "#111";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = "#fff";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
};

const TAP = 0.55;
/** 누른 자리에 번지는 동그라미. since는 누른 뒤 지난 시간(초) */
export const tap = (ctx: CanvasRenderingContext2D, [x, y]: TPoint, since: number, phone: boolean) => {
  if (since < 0 || since > TAP) return;
  ctx.globalAlpha = 0.3 * (1 - since / TAP);
  ctx.fillStyle = phone ? "#0b1030" : LENS_EDGE;
  ctx.beginPath();
  ctx.arc(x, y, 9 + 34 * smooth(0, TAP, since), 0, 2 * Math.PI);
  ctx.fill();
  ctx.globalAlpha = 1;
};

const isNarrow = (width: number, height: number, screen: TScreen) => width / height < screen.w / screen.h - 0.1;

/** 좁고 긴 칸에서는 왼쪽을 보인다. 화면 밖은 보이지 않게 한다. */
export const lookAt = (ctx: CanvasRenderingContext2D, width: number, height: number, screen: TScreen, camera: [number, number, number]): TView => {
  const fill = Math.max(width / screen.w, height / screen.h);
  const narrow = isNarrow(width, height, screen);
  const [cx, cy, near] = camera;
  const zoom = fill * (narrow ? 1 + (near - 1) * CLOSER : 1);
  const [halfW, halfH] = [width / zoom / 2, height / zoom / 2];
  const x = clamp(narrow && near === 1 ? Math.min(cx, 470) : cx, halfW, screen.w - halfW);
  const y = clamp(cy, halfH, screen.h - halfH);
  ctx.setTransform(zoom, 0, 0, zoom, width / 2 - x * zoom, height / 2 - y * zoom);
  return { zoom, x, y };
};

export class Film {
  /** 그려 둔 화면. 최근에 쓴 것만 남긴다(휴대폰의 캔버스 메모리는 적다). */
  private drawn = new Map<string, HTMLCanvasElement>();
  private forgotten = 0;

  constructor(
    readonly screens: TScreens,
    private readonly keep: number,
  ) {}

  scene(id: string): TScene {
    return SCENES[id];
  }

  /** 그려 둔 것을 버린 횟수. 멈춘 그림은 이것이 바뀌면 다시 그린다 */
  get edition() {
    return this.forgotten;
  }

  forget() {
    this.drawn.clear();
    this.forgotten += 1;
  }

  picture(id: string, scale: number): HTMLCanvasElement {
    const key = `${id}@${scale}`;
    const held = this.drawn.get(key);
    if (held) {
      this.drawn.delete(key);
      this.drawn.set(key, held);
      return held;
    }
    const screen = this.screens[id];
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(screen.w * scale);
    canvas.height = Math.round(screen.h * scale);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.scale(scale, scale);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, screen.w, screen.h);
      paintScreen(ctx, screen);
    }
    this.drawn.set(key, canvas);
    if (this.drawn.size > this.keep) {
      const [oldest] = Array.from(this.drawn.keys());
      const gone = this.drawn.get(oldest);
      this.drawn.delete(oldest);
      if (gone) gone.width = gone.height = 1;
    }
    return canvas;
  }

  /** 칸의 크기에 맞는 그림의 배율 */
  scaleFor(width: number, height: number, screen: TScreen) {
    const wanted = Math.max(width / screen.w, height / screen.h) * 1.35;
    return clamp(Math.round(wanted * 10) / 10, 1, 2.2);
  }

  private spot(screenId: string | undefined, spot: TSpot): TPoint {
    if (typeof spot !== "string") return spot;
    const [x, y, w, h] = this.screens[screenId || ""].r[spot];
    return [x + Math.min(w / 2, 150), y + h / 2];
  }

  private put(ctx: CanvasRenderingContext2D, id: string, scale: number, alpha = 1) {
    const { w, h } = this.screens[id];
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.picture(id, scale), 0, 0, w, h);
    ctx.globalAlpha = 1;
  }

  /** 새 말이 아래에서 밀어 올린다 */
  private rise(ctx: CanvasRenderingContext2D, before: string, id: string, scale: number, progress: number) {
    const eased = 1 - (1 - progress) ** 3;
    const [from, to] = [this.screens[before].r.msg0, this.screens[id].r.msg0];
    const shift = from && to ? from[1] - to[1] : 0;
    const area = TALK[isPhone(this.screens[id]) ? "phone" : "wide"];
    this.put(ctx, id, scale);
    ctx.save();
    ctx.beginPath();
    ctx.rect(...area);
    ctx.clip();
    ctx.fillStyle = "#fff";
    ctx.fillRect(...area);
    ctx.save();
    ctx.translate(0, -shift * eased);
    this.put(ctx, before, scale, 1 - eased);
    ctx.restore();
    ctx.translate(0, shift * (1 - eased));
    this.put(ctx, id, scale, eased);
    ctx.restore();
  }

  private show(ctx: CanvasRenderingContext2D, { shows }: TScene, time: number, scale: number) {
    const i = nowIn(shows, time);
    const [at, id, how = "", takes = 0.22] = shows[i];
    const before = i ? shows[i - 1][1] : null;
    const progress = before ? clamp((time - at) / takes) : 1;
    if (!before || progress >= 1 || how === "cut") this.put(ctx, id, scale);
    else if (how.startsWith(">")) {
      const [x, y, w, h] = this.screens[id].r[how.slice(1)];
      this.put(ctx, before, scale);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 2, y - 2, ((w + 4) * Math.floor(progress * 28)) / 28, h + 4);
      ctx.clip();
      this.put(ctx, id, scale);
      ctx.restore();
    } else if (how === "up") this.rise(ctx, before, id, scale, progress);
    else {
      this.put(ctx, before, scale);
      this.put(ctx, id, scale, smooth(0, 1, progress));
    }
    // 곧 나올 화면은 미리 그려 둔다
    const next = shows[i + 1];
    if (next && next[0] - time < 0.7) this.picture(next[1], scale);
  }

  /** 지금 손이 있는 자리 */
  private handAt(hand: THand[], time: number): TPoint {
    const i = nowIn(hand, time);
    const [start, end] = [hand[i], hand[i + 1]];
    const point = this.spot(start[3], start[1]);
    if (end) {
      const goal = this.spot(end[3], end[1]);
      const takes = Math.min(0.9, end[0] - start[0]);
      const u = smooth(end[0] - takes, end[0] - 0.06, time);
      point[0] += (goal[0] - point[0]) * u;
      point[1] += (goal[1] - point[1]) * u - Math.sin(u * Math.PI) * 12;
    }
    return point;
  }

  private pointer(ctx: CanvasRenderingContext2D, hand: THand[], time: number, zoom: number, phone: boolean) {
    hand.forEach(([at, spot, press, screen]) => press && tap(ctx, this.spot(screen, spot), time - at, phone));
    if (phone) return;
    const down = hand.some(([at, , press]) => press && time > at - 0.08 && time < at + 0.14);
    arrow(ctx, this.handAt(hand, time), (1.7 * (down ? 0.86 : 1)) / Math.sqrt(zoom));
  }

  private camera(camera: TCamera[] | undefined, time: number): [number, number, number] {
    if (!camera) return WHOLE;
    const i = nowIn(camera, time);
    const [start, end] = [camera[i], camera[i + 1]];
    if (!end) return [start[1], start[2], start[3]];
    const takes = Math.min(1.1, end[0] - start[0]);
    const u = ease(clamp((time - (end[0] - takes)) / takes));
    const at = (k: 1 | 2 | 3) => start[k] + (end[k] - start[k]) * u;
    return [at(1), at(2), at(3)];
  }

  private paint(ctx: CanvasRenderingContext2D, scene: TScene, time: number, scale: number, zoom: number, phone: boolean, still: boolean) {
    this.show(ctx, scene, time, scale);
    scene.boxes?.forEach(([from, to, where, name]) => {
      if (time >= from && time <= to) ring(ctx, this.screens[where].r[name], "#1a73e8", -1);
    });
    if (!still && scene.hand) this.pointer(ctx, scene.hand, time, zoom, phone);
  }

  /** 좁고 긴 칸(휴대폰): 위에는 화면 전체를 자르지 않고, 아래에는 누르는 곳을 크게 보인다. */
  private drawTall(ctx: CanvasRenderingContext2D, scene: TScene, time: number, width: number, height: number, screen: TScreen, still: boolean) {
    const zoom = width / screen.w;
    const top = screen.h * zoom;
    const near = zoom * LENS;
    const [halfW, halfH] = [width / near / 2, (height - top) / near / 2];
    const [handX, handY] = scene.hand ? this.handAt(scene.hand, time) : LENS_REST;
    const x = clamp(handX, halfW, screen.w - halfW);
    const y = clamp(handY, halfH, screen.h - halfH);
    const scale = this.scaleFor(width, height, screen);

    ctx.setTransform(zoom, 0, 0, zoom, 0, 0);
    this.paint(ctx, scene, time, scale, 1, false, still);
    ring(ctx, [x - halfW, y - halfH, 2 * halfW, 2 * halfH], LENS_EDGE, -2);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(0, top, width, height - top);
    ctx.clip();
    ctx.setTransform(near, 0, 0, near, width / 2 - x * near, (top + height) / 2 - y * near);
    this.paint(ctx, scene, time, scale, LENS, false, still);
    ctx.restore();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = LENS_EDGE;
    ctx.fillRect(0, top - 1, width, Math.max(2, zoom * 5));
  }

  /** 장면의 한 순간. still이면 손을 그리지 않는다. */
  draw(ctx: CanvasRenderingContext2D, id: string, at: number, width: number, height: number, still = false) {
    const scene = SCENES[id];
    const time = at % scene.length;
    const screen = this.screens[scene.shows[0][1]];
    const phone = isPhone(screen);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!phone && isNarrow(width, height, screen)) {
      this.drawTall(ctx, scene, time, width, height, screen, still);
      return;
    }
    const camera: [number, number, number] = phone ? [screen.w / 2, screen.h / 2, 1] : this.camera(scene.camera, time);
    lookAt(ctx, width, height, screen, camera);
    this.paint(ctx, scene, time, this.scaleFor(width, height, screen), camera[2], phone, still);
  }
}

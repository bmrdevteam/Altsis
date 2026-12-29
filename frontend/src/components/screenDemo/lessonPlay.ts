/** 따라 하기: 누를 곳을 비추고, 맞게 누르면 다음 화면으로 넘어간다. */
import { Film, TView, arrow, isPhone, lookAt, ring, smooth, tap } from "./film";
import { fitCanvas, isPaused, joinStage, prefersStill, wake } from "./stage";
import { TRect } from "./screenPaint";

/** 한 걸음: 보일 화면, 누를 곳, 그 화면까지 지나가는 화면들 */
export type TStep = { screen: string; press?: string; via?: string[] };
type TPress = { time: number; rect: TRect; point?: [number, number] };

/** 누를 곳에 다가가는 정도 */
const NEAR = 1.32;
/** 누를 곳 둘레의 여유(손가락) */
const SLACK = 14;
/** 사람이 직접 누르면 손이 다가가는 앞부분을 건너뛴다 */
const DIRECT = 0.7;
const DONE = 0.32;

export class LessonPlay {
  readonly leave: () => void;
  private at = 0;
  private shown: string;
  private waiting: string[] = [];
  private waited = 0;
  private pulse = 0;
  private press: TPress | null = null;
  private camera: [number, number, number] | null = null;
  private view: TView | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly film: Film,
    private readonly steps: TStep[],
    private readonly onStep: (at: number) => void,
  ) {
    this.shown = steps[0].screen;
    this.leave = joinStage(canvas, (ctx) => ({
      draw: (dt) => this.draw(ctx, dt),
      busy: () => Boolean(this.press || this.waiting.length),
    }));
  }

  private get target(): TRect | undefined {
    const name = this.waiting.length ? undefined : this.steps[this.at].press;
    return name ? this.film.screens[this.shown].r[name] : undefined;
  }

  go(at: number) {
    const forward = at === this.at + 1;
    this.at = at;
    const { screen, via = [] } = this.steps[at];
    this.waiting = forward && !prefersStill() ? [...via, screen] : [];
    this.waited = 0;
    this.press = null;
    if (!this.waiting.length) this.shown = screen;
    this.onStep(at);
    wake();
  }

  /** 「다음」: 손이 가서 누른 뒤 넘어간다. 끝에서는 처음부터 */
  next() {
    if (this.at === this.steps.length - 1) {
      this.go(0);
      return;
    }
    if (this.press) return;
    const rect = this.target;
    if (!rect || prefersStill() || isPaused()) {
      this.go(this.at + 1);
      return;
    }
    this.press = { time: 0, rect };
    wake();
  }

  previous() {
    this.go(Math.max(0, this.at - 1));
  }

  /** 화면을 직접 누름. 맞는 곳이 아니면 누를 곳을 크게 비춘다. */
  touch(clientX: number, clientY: number) {
    if (this.waiting.length || this.press || !this.view) return;
    const rect = this.target;
    if (!rect) {
      if (this.at < this.steps.length - 1) this.go(this.at + 1);
      return;
    }
    const box = this.canvas.getBoundingClientRect();
    const ratio = this.canvas.width / box.width;
    const x = this.view.x + ((clientX - box.left) * ratio - this.canvas.width / 2) / this.view.zoom;
    const y = this.view.y + ((clientY - box.top) * ratio - this.canvas.height / 2) / this.view.zoom;
    const [left, top, width, height] = rect;
    const hit = x > left - SLACK && y > top - SLACK && x < left + width + SLACK && y < top + height + SLACK;
    if (!hit) this.pulse = -0.5;
    else if (prefersStill()) this.go(this.at + 1);
    else this.press = { time: DIRECT, rect, point: [x, y] };
    wake();
  }

  private aim(): [number, number, number] {
    const screen = this.film.screens[this.shown];
    const rect = this.target;
    if (isPhone(screen) || !rect) return [screen.w / 2, screen.h / 2, 1];
    return [rect[0] + rect[2] / 2, rect[1] + rect[3] / 2, NEAR];
  }

  private draw(ctx: CanvasRenderingContext2D, dt: number) {
    if (!fitCanvas(this.canvas)) return;
    const { width, height } = this.canvas;
    this.pulse += dt;
    if (this.waiting.length) {
      this.waited += dt;
      if (this.waited > (this.waiting.length > 1 ? 0.55 : 0.25)) {
        this.shown = this.waiting.shift() as string;
        this.waited = 0;
      }
    }
    const screen = this.film.screens[this.shown];
    const goal = this.aim();
    const follow = 1 - Math.exp(-dt * 4.2);
    const from = this.camera && !prefersStill() ? this.camera : goal;
    this.camera = [0, 1, 2].map((k) => from[k] + (goal[k] - from[k]) * follow) as [number, number, number];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.view = lookAt(ctx, width, height, screen, this.camera);
    ctx.drawImage(this.film.picture(this.shown, this.film.scaleFor(width, height, screen)), 0, 0, screen.w, screen.h);
    if (this.target && !(this.press && this.press.time > 0.8)) this.light(ctx, this.target);
    if (this.press) this.push(ctx, dt, this.press, isPhone(screen));
  }

  private light(ctx: CanvasRenderingContext2D, rect: TRect) {
    const wave = (((this.pulse % 1.5) + 1.5) % 1.5) / 1.5;
    ctx.globalAlpha = prefersStill() ? 0 : (1 - wave) * 0.7;
    ring(ctx, rect, "#ffb020", 4 + wave * (this.pulse < 0 ? 34 : 16));
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#e89400";
    ctx.fillStyle = "rgba(255,176,32,.16)";
    ctx.beginPath();
    ctx.roundRect(rect[0] - 4, rect[1] - 4, rect[2] + 8, rect[3] + 8, 9);
    ctx.fill();
    ctx.stroke();
  }

  private push(ctx: CanvasRenderingContext2D, dt: number, press: TPress, phone: boolean) {
    press.time += dt;
    const { rect, point } = press;
    const goal: [number, number] = point ?? [rect[0] + Math.min(rect[2] / 2, 150), rect[1] + rect[3] / 2];
    const since = press.time - DIRECT;
    if (!point && !phone) {
      const near = 1 - smooth(0, 0.65, press.time);
      arrow(ctx, [goal[0] + near * 150, goal[1] + near * 110], since > -0.06 && since < 0.12 ? 1.35 : 1.6);
    }
    tap(ctx, goal, since, phone);
    if (since > DONE) this.go(this.at + 1);
  }
}

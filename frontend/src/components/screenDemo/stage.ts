/** 캔버스들을 함께 돌리는 시계. 보이는 것만 그리고, 멈추면 바뀐 것만 다시 그린다. */

export type TStage = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** 다음 순간을 그린다. dt는 지난 시간(초), 멈춰 있으면 0 */
  draw: (dt: number) => void;
  /** 멈춰 있어도 움직여야 하는가(누른 단계가 넘어가는 동안) */
  busy?: () => boolean;
  visible: boolean;
  dirty: boolean;
};

const stages = new Set<TStage>();
const listeners = new Set<() => void>();
let running = false;
let last = 0;

export const prefersStill = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
let paused = prefersStill();

const loop = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  let live = false;
  stages.forEach((stage) => {
    if (!stage.visible || document.hidden) return;
    const busy = stage.busy?.() ?? false;
    if (paused && !stage.dirty && !busy) return;
    stage.dirty = false;
    stage.draw(paused && !busy ? 0 : dt);
    live = true;
  });
  if (live) requestAnimationFrame(loop);
  else running = false;
};

export const wake = () => {
  stages.forEach((stage) => {
    if (stage.visible) stage.dirty = true;
  });
  if (running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(loop);
};

export const isPaused = () => paused;
export const setPaused = (next: boolean) => {
  paused = next;
  listeners.forEach((tell) => tell());
  wake();
};
/** 멈춤이 바뀌면 알린다. 돌려주는 것을 부르면 그만 알린다. */
export const onPause = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** 캔버스의 점 수를 보이는 크기에 맞춘다. 아직 크기가 없으면 false */
export const fitCanvas = (canvas: HTMLCanvasElement) => {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (!width || !height) return false;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return true;
};

/** 캔버스를 시계에 올린다. 보이는 동안만 그린다. */
export const joinStage = (canvas: HTMLCanvasElement, make: (ctx: CanvasRenderingContext2D) => Pick<TStage, "draw" | "busy">) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => undefined;
  const stage: TStage = { canvas, ctx, visible: false, dirty: true, ...make(ctx) };
  stages.add(stage);
  const seen = new IntersectionObserver(
    ([entry]) => {
      stage.visible = entry.isIntersecting;
      if (stage.visible) wake();
    },
    { threshold: 0.05 },
  );
  const sized = new ResizeObserver(wake);
  seen.observe(canvas);
  sized.observe(canvas);
  document.addEventListener("visibilitychange", wake);
  return () => {
    stages.delete(stage);
    seen.disconnect();
    sized.disconnect();
    document.removeEventListener("visibilitychange", wake);
  };
};

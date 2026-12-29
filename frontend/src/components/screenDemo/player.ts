/** 장면 하나를 캔버스에서 되풀이해 보인다. */
import { Film } from "./film";
import { fitCanvas, isPaused, joinStage, prefersStill, wake } from "./stage";

type TPlayer = {
  /** 다른 장면을 처음부터 */
  play: (id: string) => void;
  /** 다른 장면의 시각을 따라간다(나란히 놓인 PC와 휴대폰) */
  follow: (clock: (() => number) | null) => void;
  time: () => number;
  leave: () => void;
};
type TWatch = { onTick?: (time: number, length: number, scene: string) => void; onEnd?: () => void };

export const startPlayer = (canvas: HTMLCanvasElement, film: Film, first: string, watch: TWatch = {}): TPlayer => {
  let id = first;
  let time = 0;
  let leader: (() => number) | null = null;
  const draw = (ctx: CanvasRenderingContext2D, dt: number) => {
    if (!fitCanvas(canvas)) return;
    const { length } = film.scene(id);
    time = leader ? leader() : time + dt;
    if (time >= length) {
      const played = id;
      time = 0;
      watch.onEnd?.();
      if (played !== id) return;
    }
    // 움직임 줄이기 설정이면 다 된 모습을 보인다
    const still = prefersStill() && isPaused() && !time;
    film.draw(ctx, id, still ? length - 0.05 : time, canvas.width, canvas.height, still);
    watch.onTick?.(time, length, id);
  };
  const leave = joinStage(canvas, (ctx) => ({ draw: (dt) => draw(ctx, dt) }));
  return {
    play: (next) => {
      id = next;
      time = 0;
      wake();
    },
    follow: (clock) => {
      leader = clock;
    },
    time: () => time,
    leave,
  };
};

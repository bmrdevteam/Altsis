/** 좁은 칸(휴대폰)에서는 화면을 좌우로 자르지 않고, 아래에 누르는 곳을 크게 보인다. */
import { Film } from "./film";
import type { TScreen } from "./screenPaint";
import { SCENES } from "./scenes";

const page: TScreen = { w: 1152, h: 720, l: [], r: { b1: [200, 300, 40, 20], b4: [200, 450, 40, 20] } };
const screens = Object.fromEntries(SCENES.enr.shows.map(([, id]) => [id, page]));

/** 그림을 그릴 때마다의 배율과 옮긴 자리 */
const viewsAt = (width: number, height: number) => {
  let view = { zoom: 1, left: 0, top: 0 };
  const views: (typeof view)[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, name) => {
        if (name === "setTransform") return (zoom: number, _b: number, _c: number, _d: number, left: number, top: number) => (view = { zoom, left, top });
        if (name === "drawImage") return () => views.push(view);
        return () => undefined;
      },
      set: () => true,
    },
  ) as CanvasRenderingContext2D;
  new Film(screens, 9).draw(ctx, "enr", 2, width, height);
  return views;
};

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});

test("좁은 칸: 위에 화면 전체, 아래에 크게 본 자리", () => {
  const [whole, lens] = [viewsAt(576, 576)[0], viewsAt(576, 576).slice(-1)[0]];
  expect(whole).toEqual({ zoom: 0.5, left: 0, top: 0 });
  expect(lens.zoom).toBeGreaterThan(1);
});

test("넓은 칸: 화면 하나로 채운다", () => {
  const views = viewsAt(1152, 720);
  expect(new Set(views.map(({ zoom }) => zoom)).size).toBe(1);
});

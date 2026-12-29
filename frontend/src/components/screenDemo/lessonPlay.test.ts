/** 따라 하기의 걸음: 「다음」과 직접 누르기로 넘어가고, 틀린 곳을 누르면 그대로다. */
import { Film } from "./film";
import { LessonPlay } from "./lessonPlay";
import type { TScreen } from "./screenPaint";

const page = (r: TScreen["r"] = {}): TScreen => ({ w: 1000, h: 500, l: [], r });
const film = new Film({ a: page({ add: [100, 100, 50, 20] }), b: page(), via: page() }, 3);
const ctx = new Proxy({}, { get: (_, name) => (name === "getTransform" ? () => ({ a: 1, d: 1 }) : () => undefined), set: () => true });

let frames: FrameRequestCallback[] = [];
let time = 0;
/** 시계를 초만큼 돌린다 */
const run = (seconds: number) => {
  for (let i = 0; i < seconds * 25; i += 1) {
    time += 40;
    const now = frames;
    frames = [];
    now.forEach((frame) => frame(time));
  }
};
let onStep: jest.Mock;
let play: LessonPlay;

beforeEach(() => {
  // 시계는 모듈 하나라, 앞 시험이 남긴 순간을 버리면 다시 돌지 않는다
  jest.spyOn(performance, "now").mockImplementation(() => time);
  window.requestAnimationFrame = (frame) => frames.push(frame);
  window.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as never;
  window.IntersectionObserver = class {
    constructor(private tell: (entries: { isIntersecting: boolean }[]) => void) {}
    observe() { this.tell([{ isIntersecting: true }]); }
    disconnect() {}
  } as never;
  HTMLCanvasElement.prototype.getContext = (() => ctx) as never;
  const canvas = document.createElement("canvas");
  Object.defineProperties(canvas, { clientWidth: { value: 1000 }, clientHeight: { value: 500 } });
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 }) as DOMRect;
  onStep = jest.fn();
  play = new LessonPlay(canvas, film, [{ screen: "a", press: "add" }, { screen: "b", via: ["via"] }], onStep);
  run(3);
});
afterEach(() => {
  play.leave();
  jest.restoreAllMocks();
});

test("「다음」은 손이 가서 누른 뒤 넘어가고, 끝에서는 처음부터다", () => {
  play.next();
  expect(onStep).not.toHaveBeenCalled();
  run(1.5);
  expect(onStep).toHaveBeenLastCalledWith(1);
  run(2);
  play.next();
  expect(onStep).toHaveBeenLastCalledWith(0);
  play.previous();
  expect(onStep).toHaveBeenLastCalledWith(0);
});

test("비춘 곳을 직접 누르면 넘어가고, 다른 곳은 넘어가지 않는다", () => {
  // 누를 곳(125, 110)이 왼쪽 위라 화면은 구석에 붙어 1.32배로 보인다
  play.touch(900, 400);
  run(1);
  expect(onStep).not.toHaveBeenCalled();
  play.touch(125 * 1.32, 110 * 1.32);
  run(1);
  expect(onStep).toHaveBeenLastCalledWith(1);
});

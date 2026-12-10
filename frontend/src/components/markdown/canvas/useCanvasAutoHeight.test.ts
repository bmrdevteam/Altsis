import {
  AUTO_HEIGHT_GROWTH_LIMIT,
  AUTO_HEIGHT_GROWTH_WINDOW,
  initialAutoHeightState,
  nextAutoHeight,
} from "./useCanvasAutoHeight";
import { CANVAS_AUTO_MAX_HEIGHT, CANVAS_MIN_HEIGHT } from "./canvasModel";

describe("nextAutoHeight", () => {
  it("처음 잰 높이를 최소·최대 안으로 맞춘다", () => {
    expect(nextAutoHeight(initialAutoHeightState, 50, 0).height).toBe(CANVAS_MIN_HEIGHT);
    expect(nextAutoHeight(initialAutoHeightState, 99999, 0).height).toBe(CANVAS_AUTO_MAX_HEIGHT);
    expect(nextAutoHeight(initialAutoHeightState, 412.3, 0).height).toBe(413);
  });

  it("높이를 키울 때마다 내용도 커지는 고리는 멈춘다", () => {
    let s = nextAutoHeight(initialAutoHeightState, 300, 0);
    let h = 300;
    for (let i = 1; i <= AUTO_HEIGHT_GROWTH_LIMIT + 3; i += 1) {
      h += 40;
      s = nextAutoHeight(s, h, i * 100);
    }
    expect(s.frozen).toBe(true);
    expect(s.height).toBe(300 + 40 * (AUTO_HEIGHT_GROWTH_LIMIT - 1));
  });

  it("천천히 커지는 것은 고리로 보지 않는다", () => {
    let s = nextAutoHeight(initialAutoHeightState, 300, 0);
    for (let i = 1; i <= AUTO_HEIGHT_GROWTH_LIMIT + 3; i += 1) {
      s = nextAutoHeight(s, 300 + i * 40, i * (AUTO_HEIGHT_GROWTH_WINDOW + 100));
    }
    expect(s.frozen).toBe(false);
    expect(s.height).toBe(300 + (AUTO_HEIGHT_GROWTH_LIMIT + 3) * 40);
  });

  it("멈춘 뒤에도 줄어드는 것은 따르고 다시 풀린다", () => {
    const frozen = { height: 600, streak: AUTO_HEIGHT_GROWTH_LIMIT, lastAt: 0, frozen: true };
    expect(nextAutoHeight(frozen, 900, 10)).toBe(frozen);
    expect(nextAutoHeight(frozen, 400, 10)).toEqual({ height: 400, streak: 0, lastAt: 10, frozen: false });
  });
});

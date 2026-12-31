/** 가려진 탭에서도 쪽을 그리는가. node --test deck/test/frames.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeFrames } from "../src/frames.ts";

const setup = () => {
  const page = Object.assign(new EventTarget(), { hidden: false });
  const frames = [];
  const soon = [];
  const drawn = [];
  const request = makeFrames(page, (run) => frames.push(run), (run) => soon.push(run));
  const hide = (hidden) => {
    page.hidden = hidden;
    page.dispatchEvent(new Event("visibilitychange"));
  };
  return { frames, soon, drawn, hide, draw: (name) => request(() => drawn.push(name)) };
};

test("보이는 동안에는 다음 화면 그리기에 한꺼번에 그린다", () => {
  const { frames, soon, drawn, draw } = setup();
  draw("가");
  draw("나");
  assert.equal(frames.length, 1);
  assert.equal(soon.length, 0);
  frames[0]();
  assert.deepEqual(drawn, ["가", "나"]);
});

test("가려진 동안에는 화면 그리기를 기다리지 않는다", () => {
  const { frames, soon, drawn, hide, draw } = setup();
  hide(true);
  draw("가");
  assert.equal(frames.length, 0);
  soon[0]();
  assert.deepEqual(drawn, ["가"]);
});

test("기다리던 중에 가려지면 남은 것을 그리고, 그 뒤의 것도 막히지 않는다", () => {
  const { frames, soon, drawn, hide, draw } = setup();
  draw("가");
  hide(true);
  assert.deepEqual(drawn, ["가"]);
  draw("나");
  soon[0]();
  assert.deepEqual(drawn, ["가", "나"]);
  frames[0]();
  assert.deepEqual(drawn, ["가", "나"]);
});

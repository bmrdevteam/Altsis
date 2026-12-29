/** 고치기 전에 함께 바뀔 줄을 따로 찾아 안내로 싣는다. */
import { findEditReach, reachIn, reachNote, textToEdit } from "../editReach.js";

const text = ["# 지진파로 거리 어림하기", "", ...Array.from({ length: 12 }, (_, i) => `${i + 1}. 설명 줄은 학생이 읽고 따라 하기 쉽게 적습니다.`), "진원에서 120km 떨어진 곳", "P파 도착: 120 ÷ 8 = 15초"].join("\n");
const history = [{ role: "user", content: "발표 글 써 줘" }, { role: "assistant", content: text }];
const message = "거리를 200km로 바꿔 줘";
const reply = JSON.stringify({ changes: ["120 → 200"], lines: [{ n: 15, to: "200 ÷ 8 = 25초" }, { n: 14, to: "200km" }, { n: 99, to: "없음" }, { n: 14, to: "겹침" }, { n: 1, to: "" }] });

describe("함께 바뀔 줄", () => {
  test("앞 글에 있는 줄만 앞 글의 차례로 남긴다", () => {
    expect(reachIn(reply, text)).toEqual([
      { line: "진원에서 120km 떨어진 곳", to: "200km" },
      { line: "P파 도착: 120 ÷ 8 = 15초", to: "200 ÷ 8 = 25초" },
    ]);
    expect(reachIn("모르겠습니다", text)).toEqual([]);
  });
  test("거의 다 바뀌는 부탁이면 목록을 주지 않는다", () => {
    expect(reachIn(JSON.stringify({ lines: Array.from({ length: 14 }, (_, i) => ({ n: i + 1, to: "새로" })) }), text)).toEqual([]);
  });
  test("고치는 말이고 앞 글이 있을 때만 부른다", async () => {
    let calls = 0;
    const generate = async () => { calls += 1; return { text: reply }; };
    expect(reachNote(await findEditReach({ message, history, generate }))).toContain("- 진원에서 120km 떨어진 곳 → 200km");
    await findEditReach({ message: "이거 몇 쪽이야?", history, generate });
    await findEditReach({ message, history: [], generate });
    expect(calls).toBe(1);
    expect(textToEdit({ message, history: [{ role: "assistant", content: "네." }] })).toBe("");
    expect(await findEditReach({ message, history, generate: null })).toEqual([]);
    expect(reachNote([])).toBe("");
  });
});

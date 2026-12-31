/** 챗봇은 캘린더에 실린 일정을 받고도 오늘이 며칠인지 몰라 「오늘 내 일정」에 답하지 못했다(2026-12-31 피클 133묶음). */
import { CHAT_HANDOFF_MARK, pageDataLimit } from "../../src/services/alterChatBoundary.js";
import { ALTER_PAGE_DATA_POLICY } from "../../src/services/alterCorePrompt.js";
import { chatNowNote } from "../../src/services/alterChatNow.js";

const NOW = new Date("2026-12-31T11:27:00Z");

test("오늘과 캘린더 화면과 같은 이번 주(일~토)를 적는다", () => {
  const note = chatNowNote({ academy: {}, now: NOW });
  expect(note).toContain("2026. 12. 31.");
  expect(note).toMatch(/이번 주\(일~토\): 12\/27\(일\).*1\/2\(토\)/);
});

test("학교 시간대를 저장한 학원은 그 날짜로 적는다", () => {
  expect(chatNowNote({ academy: { timezone: "Pacific/Auckland" }, now: NOW })).toContain("2027. 01. 01.");
});

test("1:1 메시지 읽기를 끈 학교에서 메시지를 말하면 까닭과 켜는 곳을 알려 준다(#3223 136묶음)", () => {
  const note = (academy, message) => chatNowNote({ academy, message, now: NOW });
  expect(note({ alterDmReadEnabled: false }, "안 읽은 1:1 메시지 정리해 줘")).toContain("「1:1 메시지 읽기」가 꺼져 있어");
  expect(note({ alterDmReadEnabled: true }, "안 읽은 1:1 메시지 정리해 줘")).not.toContain("꺼져 있어");
  expect(note({}, "오늘 일정 알려 줘")).not.toContain("1:1");
});

test("화면에 없는 자료는 다른 자료로 바꿔 답하지 않고 넘김 규칙을 따르게 한다", () => {
  expect(ALTER_PAGE_DATA_POLICY).toContain("화면의 다른 자료로 바꿔 답하거나 추측으로 채우지 말고");
});

test("화면 자료 뒤에서 종류가 다른 물음을 넘기게 하고, 에이전트를 쓰지 않는 대화에는 적지 않는다", () => {
  expect(pageDataLimit({})).toContain(CHAT_HANDOFF_MARK);
  expect(pageDataLimit({ noAgent: true })).toBe("");
});

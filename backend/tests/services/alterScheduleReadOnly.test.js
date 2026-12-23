import { normalizeScheduleInput, assertReadOnlyPrompt } from "../../src/services/alterScheduleTime.js";

const ok = (text) => expect(() => assertReadOnlyPrompt(text)).not.toThrow();
const refused = (text) => expect(() => assertReadOnlyPrompt(text)).toThrow(/조회와 안내만/);

describe("예약 내용은 조회·안내만 (보내 줘 = 나에게 전해 줘)", () => {
  test("결과를 나에게 보내 달라는 말은 받음(2026-12-17 하루 정리 측정 db-morning-routine)", () => {
    ok("그날 할 일이랑 조언 정리해서 보내 줘");
    ok("미제출 학생 목록 보내 주세요");
    ok("나에게 오늘 일정 보내 줘");
    // 모델이 예약 내용을 이름꼴로 적어도(r3: 「사용자에게 … 보내기」) 결과는 본인에게만 간다.
    ok("매일 아침 오늘 할 일과 조언을 정리해서 사용자에게 보내기");
    ok("결과 보내기");
  });
  test("다른 사람에게 보내거나 메일·문자를 보내는 말, 쓰기 말은 막음", () => {
    refused("학부모에게 결과 보내 줘");
    refused("선생님께 미제출 명단 보내 줘");
    refused("미제출 학생에게 메일 보내 줘");
    refused("문자 보내 줘");
    refused("안내 보내기");
    refused("과제 채점해 줘");
    refused("일정 지워 줘");
  });
});

describe("예약 시각·조회 말(#2649)", () => {
  test("「제출하지 않은 학생을 정리해 줘」는 조회다", () => {
    expect(assertReadOnlyPrompt("과제를 아직 제출하지 않은 학생을 정리해 줘")).toBeTruthy();
    expect(() => assertReadOnlyPrompt("과제를 대신 제출해 줘")).toThrow();
  });

  test("「한 번」 시각의 벽시계는 예약 시간대로 읽는다", () => {
    expect(normalizeScheduleInput({ kind: "once", onceAt: "2026-12-30T10:00" }, "Asia/Seoul").onceAt.toISOString()).toBe("2026-12-30T01:00:00.000Z");
    expect(normalizeScheduleInput({ kind: "once", onceAt: "2026-12-30T01:00:00.000Z" }, "Asia/Seoul").onceAt.toISOString()).toBe("2026-12-30T01:00:00.000Z");
    expect(() => normalizeScheduleInput({ kind: "once", onceAt: "" }, "Asia/Seoul")).toThrow("한 번 실행할 시각이 필요합니다.");
  });
});

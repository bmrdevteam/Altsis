/**
 * 앞 답을 가리키는 전송("그 학생들한테 보내 줘")과 여러 명 받는 사람 나누기.
 * 2026-12-11 하루 평가: 빈칸 학생 3명을 답한 뒤 "그 학생들한테 메시지 보내 줘"가 네 번 모두 거절됨.
 */
import { askedToSend, splitRecipients } from "../defs/sendDirectMessage.tool.js";
import { stepText } from "../../core/stepText.js";

const prior = "2학년 과학 수행평가가 비어 있는 학생은 홍길동03, 홍길동06, 홍길동08입니다.";

describe("앞 답을 가리키는 전송", () => {
  test("그 학생들 + 보내 줘면 앞 답에 나온 이름만 인정", () => {
    const msg = "그 학생들한테 생태계 관찰 보고서 내라고 메시지 보내 줘";
    expect(askedToSend(msg, "홍길동03", { priorAnswer: prior })).toBe(true);
    expect(askedToSend(msg, "홍길동08", { priorAnswer: prior })).toBe(true);
    expect(askedToSend(msg, "홍길동01", { priorAnswer: prior })).toBe(false);
  });

  test("가리키는 말이 없으면 앞 답의 이름도 인정하지 않음", () => {
    expect(askedToSend("보고서 내라고 메시지 보내 줘", "홍길동03", { priorAnswer: prior })).toBe(false);
  });

  test("보내 달라는 말이 없으면 안 됨", () => {
    expect(askedToSend("그 학생들 보고서 어떻게 됐어?", "홍길동03", { priorAnswer: prior })).toBe(false);
  });

  test("앞 답이 없으면 지칭만으로는 안 됨", () => {
    expect(askedToSend("그 학생들한테 메시지 보내 줘", "홍길동03")).toBe(false);
  });

  test("이 세 명, 걔네 같은 말", () => {
    expect(askedToSend("이 세 명한테 메시지 보내 줘", "홍길동06", { priorAnswer: prior })).toBe(true);
    expect(askedToSend("걔네한테 쪽지 남겨 줘", "홍길동06", { priorAnswer: prior })).toBe(true);
  });

  test("예전 규칙 그대로", () => {
    expect(askedToSend("김하나에게 내일 준비물 메시지 보내 줘", "김하나")).toBe(true);
    expect(askedToSend("dmStu1이요", "dmStu1")).toBe(true);
    expect(askedToSend("받은 메시지 요약해서 보내 줘", "김하나")).toBe(false);
  });
});

describe("받는 사람 나누기", () => {
  test("쉼표·와/과", () => {
    expect(splitRecipients("홍길동03, 홍길동06,홍길동08")).toEqual(["홍길동03", "홍길동06", "홍길동08"]);
    expect(splitRecipients("김하나 와 이두리")).toEqual(["김하나", "이두리"]);
    expect(splitRecipients("김하나, 김하나")).toEqual(["김하나"]);
  });
});

describe("단계 문구", () => {
  test("하지 않고 돌아온 도구는 완료로 안 보임", () => {
    expect(stepText({ error: "NOT_ASKED", summary: "사용자가 이번 메시지에서 보내 달라고 하지 않아 카드를 만들지 않았습니다." })).toBe(
      "하지 않음"
    );
  });
});

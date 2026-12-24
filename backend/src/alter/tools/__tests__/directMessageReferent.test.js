/**
 * 앞 답을 가리키는 전송("그 학생들한테 보내 줘")과 여러 명 받는 사람 나누기.
 * 2026-12-11 하루 평가: 빈칸 학생 3명을 답한 뒤 "그 학생들한테 메시지 보내 줘"가 네 번 모두 거절됨.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import sendDirectMessage, {
  askedToSend,
  AUTHOR_NOTE_MESSAGE,
  authorNoteInMessage,
  missingDeadline,
  splitRecipients,
  priorDeadline,
  thinComposedMessage,
  THIN_MESSAGE,
  vagueDeadlineSentence,
} from "../defs/sendDirectMessage.tool.js";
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

describe("지어 쓴 한 줄 글은 한 번 돌려보낸다(2026-12-11 하루 평가 2차 3번)", () => {
  const ask = "그 학생들한테 생태계 관찰 보고서 내라고 메시지 보내 줘";

  test("한 문장짜리 짧은 글만 얇다고 본다", () => {
    expect(thinComposedMessage(ask, "생태계 관찰 보고서를 제출해 주세요.")).toBe(true);
    expect(
      thinComposedMessage(
        ask,
        "2학년 과학 생태계 관찰 보고서가 아직 제출되지 않았어요. 12월 14일(월) 수업 전까지 제출해 주세요."
      )
    ).toBe(false);
  });

  test("언제인지 적은 짧은 글은 얇다고 보지 않는다", () => {
    const asked = "김민지 학생에게 내일 과학 시간에 실험복 챙겨 오라고 1:1 메시지 보내 줘";
    expect(thinComposedMessage(asked, "내일 과학 시간에 실험복을 챙겨 오세요.")).toBe(false);
    expect(thinComposedMessage(ask, "12월 14일까지 보고서를 제출해 주세요.")).toBe(false);
    expect(thinComposedMessage(ask, "보고서를 제출해 주세요.")).toBe(true);
  });

  test("사용자가 직접 적은 글은 건드리지 않는다", () => {
    expect(thinComposedMessage('홍길동03에게 "내일 준비물 챙겨" 보내 줘', "내일 준비물 챙겨")).toBe(false);
  });

  test("한 턴에 한 번만 redo로 돌려보낸다", async () => {
    const ctx = { userMessage: ask, priorAnswer: prior, turnFacts: {} };
    const first = await (sendDirectMessage.propose || sendDirectMessage.handler)(ctx, { to: "홍길동03", message: "보고서 제출해 주세요." });
    expect(first).toMatchObject({ error: "THIN_MESSAGE", redo: true });
    expect(first.summary).toBe(THIN_MESSAGE);
    expect(ctx.turnFacts.dmBodyRetried).toBe(true);
  });
});

describe("받는 사람이 읽을 글에 든 속말과 빠진 기한", () => {
  const ask = "그 학생들한테 생태계 관찰 보고서 내라고 메시지 보내 줘";
  const leaked =
    "2학년 과학 수행평가와 관련해 안내드립니다. 생태계 관찰 보고서를 제출해 주세요. 제출 기한은 정보가 없어 안내하지 않습니다.";

  test("자료에 없어서 안 적었다는 말과 날짜 없는 기한 문장은 속말로 본다", () => {
    expect(authorNoteInMessage(ask, leaked)).toBe(true);
    expect(authorNoteInMessage(ask, "2학년 과학 생태계 관찰 보고서를 제출해 주세요. 기한은 추후 안내하겠습니다.")).toBe(true);
  });

  test("사용자가 그대로 적은 글은 건드리지 않는다", () => {
    expect(authorNoteInMessage('홍길동03에게 "자료에 없는 내용은 다시 확인해" 보내 줘', "자료에 없는 내용은 다시 확인해")).toBe(false);
  });

  test("속말이 든 글은 한 턴에 한 번 돌려보낸다", async () => {
    const ctx = { userMessage: ask, priorAnswer: "비어 있는 학생은 홍길동03입니다.", turnFacts: {} };
    const out = await sendDirectMessage.propose(ctx, { to: "홍길동03", message: leaked });
    expect(out).toMatchObject({ error: "AUTHOR_NOTE", redo: true, summary: AUTHOR_NOTE_MESSAGE });
    expect(ctx.turnFacts.dmNoteRetried).toBe(true);
  });

  test("하라는 글에 언제까지가 없으면 빠진 기한으로 본다", () => {
    expect(missingDeadline("2학년 과학 수행평가 안내입니다. 생태계 관찰 보고서를 제출해 주세요.")).toBe(true);
    expect(missingDeadline("생태계 관찰 보고서를 12월 14일(월)까지 제출해 주세요.")).toBe(false);
    expect(missingDeadline("다음 주 월요일까지 보고서 내 주세요.")).toBe(false);
    expect(missingDeadline("오늘 수업 수고 많았어요.")).toBe(false);
  });
});

describe("날짜 없이 기한을 말하는 문장", () => {
  test("돌려 쓴 기한 문장을 잡는다", () => {
    expect(vagueDeadlineSentence("생태계 관찰 보고서를 제출해 주세요. 제출 기한 안내는 별도로 확인해 주세요.")).toBe(true);
    expect(authorNoteInMessage("그 학생들한테 보고서 내라고 보내 줘", "보고서를 내 주세요. 마감은 추후 안내합니다.")).toBe(true);
  });
  test("날짜가 있는 기한 문장은 그대로 둔다", () => {
    expect(vagueDeadlineSentence("보고서를 12월 16일(수)까지 제출해 주세요. 기한은 12월 16일입니다.")).toBe(false);
    expect(vagueDeadlineSentence("보고서는 다음 주 월요일 마감입니다.")).toBe(false);
  });
});

describe("앞 답의 마감을 글에 넣게 한다(2026-12-12 하루 평가: 앞 답에 마감이 있는데 다시 물음)", () => {
  const priorWithDue = "미제출 학생은 **남구름, 문새벽, 서들꽃**입니다. 제출 마감은 **12월 16일(수) 23:59**입니다.";

  test("앞 답에서 마감 날짜를 찾는다", () => {
    expect(priorDeadline(priorWithDue)).toBe("12월 16일(수) 23:59");
    expect(priorDeadline("「보고서」 마감: 12월 16일(수)")).toBe("12월 16일(수)");
    expect(priorDeadline("12월 16일에 상담이 있습니다.")).toBe("");
    expect(priorDeadline("")).toBe("");
  });

  test("기한 없이 할 일을 시키면 카드 전에 한 번 앞 답의 마감을 넣게 한다", async () => {
    const ctx = {
      userMessage: "그 학생들한테 마감 지키라고 메시지 보내 줘",
      priorAnswer: priorWithDue,
      turnFacts: {},
    };
    const first = await (sendDirectMessage.propose || sendDirectMessage.handler)(ctx, {
      to: "남구름",
      message: "2학년 과학 「학교 주변 생태계 관찰 보고서」를 아직 제출하지 않았어요. 꼭 제출해 주세요.",
    });
    expect(first).toMatchObject({ error: "KNOWN_DEADLINE", redo: true });
    expect(first.summary).toContain("12월 16일(수) 23:59");
    expect(first.summary).not.toContain("선생님께 물으세요");
  });
});

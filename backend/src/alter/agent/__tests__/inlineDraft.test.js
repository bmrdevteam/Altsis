import { inlineShortDraft } from "../inlineDraft.js";
import { hasPriorDraft } from "../runAlterAgent.js";

const short = { kind: "document", title: "인사", content: "한 해 동안 고마웠습니다. 새해 복 많이 받으세요." };

describe("짧은 글은 답으로", () => {
  test("짧은 꼴을 정했고 문서 종류를 말하지 않은 요청만 옮긴다", () => {
    expect(inlineShortDraft(short, "송년 감사 인사 문자 한 줄만")).toBe(short.content);
    expect(inlineShortDraft(short, "좀 더 짧게, 문자로 보낼 수 있게 3줄로 줄여 줘")).toBe(short.content);
    // 문서 종류를 말하면 카드를 둔다.
    expect(inlineShortDraft(short, "짧은 공지문 써 줘")).toBeNull();
    expect(inlineShortDraft(short, "Write a short notice to parents")).toBeNull();
    // '담임에게 문자로 신청'은 결과물의 꼴이 아니다.
    expect(inlineShortDraft(short, "상담 주간 안내 써 줘. 신청은 담임에게 문자로")).toBeNull();
    expect(inlineShortDraft({ ...short, content: "가".repeat(400) }, "문자 한 줄만")).toBeNull();
    expect(inlineShortDraft({ kind: "activity", description: "x" }, "문자 한 줄만")).toBeNull();
  });

  test("앞 대화의 초안 흔적을 알아본다", () => {
    expect(hasPriorDraft([{ role: "assistant", content: "작성했습니다.\n\n[작성한 문서「공개수업 안내」]\n본문" }])).toBe(true);
    expect(hasPriorDraft([{ role: "assistant", content: "[이전 문서 결과] 요약" }])).toBe(true);
    expect(hasPriorDraft([{ role: "user", content: "[작성한 문서「x」]" }])).toBe(false);
    expect(hasPriorDraft(undefined)).toBe(false);
  });
});

describe("문서 도구 없이 답으로 바로 준 짧은 글(2026-12-11 6차 측정: 감사 문자에만 발신이 빠짐)", () => {
  const { isMessageBodyAnswer } = require("../inlineDraft.js");
  const ask = "학부모님께 보낼 송년 감사 인사 문자 한 줄만";

  test("보낼 글 자체면 참", () => {
    expect(isMessageBodyAnswer("올 한 해 보내 주신 관심과 협조에 감사드리며, 행복한 연말 보내시길 바랍니다.", ask)).toBe(true);
  });

  test("글에 대한 말·인용·질문·목록이 섞였거나 짧은 글 요청이 아니면 거짓", () => {
    expect(isMessageBodyAnswer("이렇게 보내 보세요: 올 한 해 감사했습니다.", ask)).toBe(false);
    expect(isMessageBodyAnswer("“올 한 해 감사했습니다.”", ask)).toBe(false);
    expect(isMessageBodyAnswer("누구에게 보낼 문자인가요?", ask)).toBe(false);
    expect(isMessageBodyAnswer("- 올 한 해 감사했습니다.", ask)).toBe(false);
    expect(isMessageBodyAnswer("올 한 해 감사했습니다.", "학부모 감사 인사 가정통신문 써 줘")).toBe(false);
  });
});

import { answerAsDocument, inlineShortDraft, withoutDocMark } from "../inlineDraft.js";
import { hasPriorDraft } from "../runAlterAgent.js";

const short = { kind: "document", title: "인사", content: "한 해 동안 고마웠습니다. 새해 복 많이 받으세요." };

describe("짧은 글은 답으로", () => {
  test("짧은 꼴을 정했고 문서 종류를 말하지 않은 요청만 옮긴다", () => {
    expect(inlineShortDraft(short, "송년 감사 인사 문자 한 줄만")).toBe(short.content);
    expect(inlineShortDraft(short, "좀 더 짧게, 문자로 보낼 수 있게 3줄로 줄여 줘")).toBe(short.content);
    // 드라이브에 파일로 두라면 「한 줄만」이어도 카드를 둔다(#3443).
    expect(inlineShortDraft(short, "내 드라이브의 시험 폴더에 새 파일로 저장해 주세요. 본문은 딱 한 줄만")).toBeNull();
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

describe("answerAsDocument", () => {
  const plan = [
    "```markdown",
    "# 수업 계획안: 물질의 상태 변화",
    "- **학습 목표:** 분자 배열을 설명한다.",
    "## 도입 (5분)",
    "아이스크림이 녹는 까닭을 묻는다. ".repeat(8),
    "## 전개 (35분)",
    "분자 모형으로 상태 변화를 비교한다. ".repeat(8),
    "## 정리 (5분)",
    "퀴즈로 점검한다.",
    "```",
  ].join("\n");

  it("문서를 써 달라는 요청에 답으로 쓴 긴 문서는 문서 초안으로 옮긴다", () => {
    const doc = answerAsDocument(plan, "중학교 2학년 과학 '물질의 상태 변화' 45분 1차시 수업 계획안 써 줘");
    expect(doc.title).toBe("수업 계획안: 물질의 상태 변화");
    expect(doc.content.startsWith("# 수업 계획안")).toBe(true);
    expect(doc.content.includes("```")).toBe(false);
  });

  it("묻는 말·보드 글·짧은 답·제목 없는 답은 옮기지 않는다", () => {
    expect(answerAsDocument(plan, "수업 계획안에 꼭 들어갈 항목이 뭐야?")).toBeNull();
    expect(answerAsDocument(plan, "공지를 게시판에 써 줘")).toBeNull();
    expect(answerAsDocument("# 계획안\n## 도입\n짧음", "수업 계획안 써 줘")).toBeNull();
    expect(answerAsDocument("긴 글입니다. ".repeat(80), "수업 계획안 써 줘")).toBeNull();
    expect(answerAsDocument(plan, "오늘 할 일 정리해 줘")).toBeNull();
  });
});

test("답을 문서로 옮길 때 사용자에게 한 확인 말은 문서에서 뺀다", () => {
  const rest = "### 1. 계획\n\n" + "내용을 적습니다. ".repeat(80);
  const doc = answerAsDocument(`## 수행평가 계획\n\n수강생이 0명입니다. 명단을 확인해 주세요.\n\n이 계획은 한 학기용입니다.\n\n${rest}`, "수행평가 계획서 써 줘");
  expect(doc.note).toBe("수강생이 0명입니다. 명단을 확인해 주세요.");
  expect(doc.content).toBe(`## 수행평가 계획\n\n이 계획은 한 학기용입니다.\n\n${rest.trim()}`);
});

describe("withoutDocMark", () => {
  const body = `# 현장학습 안내\n\n${"일시와 장소를 알립니다. ".repeat(40).trim()}\n\n햇살중학교장`;
  const mark = "[작성한 문서「현장학습 안내」]";
  const offer = "장소가 정해지면 알려 주세요. 그때 칸을 채워 드리겠습니다.";

  it("머리 줄 앞의 말은 답에, 뒤의 글은 문서에 둔다", () => {
    expect(withoutDocMark(`안내문을 만들었습니다.\n\n${mark}\n\n${body}\n\n${offer}`, false)).toEqual({
      text: `안내문을 만들었습니다.\n\n${offer}`,
      doc: { title: "현장학습 안내", content: body },
    });
    expect(withoutDocMark(`${mark}\n${body}`, false).doc.content).toBe(body);
  });

  it("카드가 이미 있거나 머리 줄뿐이면 그 줄(과 옮겨 적은 본문)만 치운다", () => {
    expect(withoutDocMark(`고쳤습니다.\n\n${mark}\n${body}`, true)).toEqual({ text: "고쳤습니다.", doc: null });
    expect(withoutDocMark("고쳤습니다.\n\n[작성한 문서「수업안」는 전체 4,591자입니다.]", true)).toEqual({ text: "고쳤습니다.", doc: null });
    expect(withoutDocMark("머리 줄이 없는 답입니다.", false)).toBeNull();
  });
  test("도구 호출을 글로 쓴 답은 카드로 옮긴다", () => {
    expect(withoutDocMark(`기한을 넣었습니다.\n\n문서 작성\ntitle: 시설 사용 협조 요청\ncontent:\n${body}`, false)).toEqual({ text: "기한을 넣었습니다.", doc: { title: "시설 사용 협조 요청", content: body } });
  });
});

test("고치던 문서가 있으면 「한 줄만」이어도 카드를 거두지 않는다", () => {
  const draft = { kind: "document", title: "안내", content: "학부모님께 알립니다." };
  const ask = "반으로 줄여 줘. 인사말은 한 줄만.";
  expect(inlineShortDraft(draft, ask)).toBe(draft.content);
  expect(inlineShortDraft(draft, ask, "# 안내\n\n긴 본문")).toBeNull();
});

describe("문서 말고 답에 달라는 말(#2847 74·75묶음)", () => {
  const ask = "7명을 채점해 줘. 문서는 만들지 말고 채팅 답에 문항별 점수표와 총점표를 바로 보여 줘.";
  const tables = `# 채점 결과\n## 문항별 점수표\n| 학생 | 1번 |\n|---|---|\n${"| 가 | 30 |\n".repeat(50)}\n## 총점표\n| 순위 | 합계 |\n|---|---|\n| 1 | 98 |`;
  it("답에 쓴 표를 문서 카드로 옮기지 않고, 문서로 만들었으면 답으로 되돌린다", () => {
    expect(answerAsDocument(tables, ask)).toBeNull();
    expect(answerAsDocument(tables, "채점 결과 문서 만들어 줘")).not.toBeNull();
    expect(inlineShortDraft({ kind: "document", title: "채점 결과", content: tables }, ask, "앞 형성평가")).toBe(tables);
    expect(inlineShortDraft({ kind: "document", title: "채점 결과", content: tables }, "채점 결과 문서 만들어 줘")).toBeNull();
  });
});

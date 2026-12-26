/** 앞 대화를 이어 문서를 쓰거나 고치는 턴(#2857 #2858 #2861). */
import { isDocEdit } from "../../core/draftEdit.js";
import { draftAppliesHere } from "../../skills/catalog.js";
import { withConversation } from "../../skills/screenDraft.js";
import createReminder from "../defs/createReminder.tool.js";
import useSkill from "../defs/useSkill.tool.js";
import writeDocument from "../defs/writeDocument.tool.js";

const RULES = "# 학급 규칙 안내\n\n## 확정된 규칙\n1. 교실에서는 실내화를 신습니다.\n2. 점심시간에는 줄을 섭니다.\n\n## 추후 논의 사항\n- 자리 바꾸기 주기";

test("말투를 바꾼 글은 제목이 달라져도 버리지 않고 카드로 낸다(#2858)", async () => {
  const ctx = { priorDoc: { title: "학급 규칙 안내", content: RULES }, priorDraft: true, turnFacts: {}, userMessage: "딱딱한 공문 말투 말고 친근한 게시판 말투로 바꿔 줘" };
  const out = await writeDocument.handler(ctx, { title: "학급 규칙 안내", content: "# 우리 반 약속\n\n교실에서는 실내화를 신어요. 점심시간에는 줄을 서요." });
  expect(out.error).toBeUndefined();
  expect(out.draft.content).toContain("실내화를 신어요");
});

test("게시판에 올리라는 말은 한 번만 보드 글로 돌려보낸다", async () => {
  const ctx = { turnFacts: {}, userMessage: "우리 반 약속을 게시판에 써 줘" };
  const args = { title: "우리 반 약속", content: "# 우리 반 약속\n\n실내화를 신어요." };
  expect(await writeDocument.handler(ctx, args)).toMatchObject({ redo: true, redoWith: "write_post" });
  expect((await writeDocument.handler(ctx, args)).draft.kind).toBe("document");
});

test("앞 문서와 다른 글이면 고치기로 보지 않는다(#2861)", async () => {
  const prior = { title: "상담 예약 안내", content: "# 상담 예약 안내\n\n## 예약 가능한 시간\n15:00 예약됨, 15:30 빈 자리, 16:00 빈 자리" };
  const said = "독서 주간 기안 문서 초안을 결재 칸을 넣어서 문서 카드로 만들어 줘";
  const content = "# 독서 주간 운영 계획\n\n| 담당 | 부장 | 교감 |\n| --- | --- | --- |\n\n1. 목적: 책 읽는 문화\n2. 붙임: 예산표";
  expect(isDocEdit(said, prior, "독서 주간 운영 계획", content)).toBe(false);
  expect(isDocEdit("표를 넣어 줘", prior, "", `${prior.content}\n\n| 시간 | 상태 |`)).toBe(true);
  // 문서로 달라고 했으니 양식부터 찾으라며 본문을 버리지 않는다.
  const out = await writeDocument.handler({ priorDoc: prior, turnFacts: {}, userMessage: said }, { title: "독서 주간 운영 계획", content });
  expect(out.draft).toMatchObject({ kind: "document", writeMode: "create" });
});

test("문서 편집 화면 밖의 문서 초안은 대화를 아는 문서 도구가 쓴다(#2857)", async () => {
  expect(draftAppliesHere("document-draft", { pageType: "calendar" })).toBe(false);
  expect(draftAppliesHere("document-draft", { pageType: "document" })).toBe(true);
  const out = await useSkill.handler({ skillGate: {}, pageContext: { pageType: "calendar" }, userMessage: "방금 정리한 내용으로 문서 초안을 만들어 줘" }, { skillId: "document-draft", request: "문서 초안", material: "" });
  expect(out).toMatchObject({ redo: true, redoWith: "write_document" });
});

test("문서 편집 화면의 초안은 앞 대화를 자료로 받는다(#2857)", () => {
  const ctx = withConversation("document-draft", { pageContext: { pageType: "document", sourceText: "첨부 글" } }, "2027년 1월 8일 오후 2시 강당");
  expect(ctx.pageContext.sourceText).toContain("첨부 글");
  expect(ctx.pageContext.sourceText).toContain("1월 8일 오후 2시 강당");
  const other = { pageContext: {} };
  expect(withConversation("form-draft", other, "글")).toBe(other);
});

test("알릴 날을 말하지 않았으면 지어내지 않고 묻는다(#2851)", async () => {
  const out = await createReminder.propose({ userMessage: "할 일 만들어 줘. 마감일은 정하지 않았어." }, { title: "미정값 확인", time: "09:00" });
  expect(out).toMatchObject({ error: "NEED_DATE" });
  expect(out.summary).toContain("ask_user");
});

import { asksToAct } from "../lib/externalGuard.js";
import { screenDraftSkill } from "../../skills/screenDraft.js";
import writeDocument from "../defs/writeDocument.tool.js";
import { missedFormsNote } from "../../../services/alterSearchPick.js";

// 2026-12-22 피클·뮤즈 재검증(#1970 #1873 #2407)에서 남은 결.
describe("묶음 5", () => {
  test("「상단 고정을 풀어 줘」는 바꾸라는 말이다(#1970: 읽은 글만 보고 저장하지 않는 막음에 걸림)", () => {
    expect(asksToAct("「[피클 시험] 72R 신청」 활동의 상단 고정을 풀어 줘.")).toBe(true);
    expect(asksToAct("이 수학 문제 풀어 줘")).toBe(false);
  });

  test("양식을 물었는데 글·관리자 양식 표만 본 검색은 보드 활동 표를 보지 않았다고 밝힌다(#1873)", () => {
    expect(missedFormsNote("「72R」이 들어간 글과 양식을 최신순으로 찾아 줘", ["posts", "admin_forms"])).toHaveLength(1);
    expect(missedFormsNote("「72R」이 들어간 글과 양식을 찾아 줘", ["posts", "forms"])).toEqual([]);
    expect(missedFormsNote("수강 신청 몇 명이야", ["enrollments"])).toEqual([]);
  });

  test("응답 칩을 고른 턴의 문서 초안은 응답 초안이다(#2407)", () => {
    const page = { pageType: "form-response", pickedSkill: "form-response-draft" };
    expect(screenDraftSkill({ skillId: "document-draft" }, page).skillId).toBe("form-response-draft");
    expect(screenDraftSkill({ skillId: "document-draft" }, { pageType: "form-response" }).skillId).toBe("document-draft");
  });

  test("응답 칩을 고른 턴의 글 문서는 한 번 응답 초안으로 돌려보낸다(#2407)", async () => {
    const ctx = { userMessage: "이 표의 빈 칸을 채워 문서 초안을 작성해 줘", turnFacts: {}, pageContext: { pageType: "form-response", pickedSkill: "form-response-draft" } };
    const first = await writeDocument.handler(ctx, { title: "12월 시험 시간표", content: "# 12월 시험 시간표\n\n1교시 국어" });
    expect(first.redo).toBe(true);
    expect(first.summary).toContain("form-response-draft");
  });
});

describe("HTML 웹 문서는 글 문서 초안 스킬로 가지 않는다(#2147 74R)", () => {
  test("「…초안을 웹 문서(HTML)로」는 규칙이 문서 초안을 고르지 않는다", async () => {
    const { routeTurn } = await import("../../routing/routeTurn.js");
    const html = routeTurn({ message: "간단한 시간표 안내 웹페이지 초안을 웹 문서(HTML)로 만들어 줘. 제목은 「74R 시간표 안내」." });
    expect(html.skill).not.toBe("document-draft");
    expect(routeTurn({ message: "회의록 문서 초안 작성해 줘" }).skill).toBe("document-draft");
  });
});

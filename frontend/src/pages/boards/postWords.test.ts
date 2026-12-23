import i18n from "i18n";
import { localDateTimeText } from "utils/localDateText";
import { postReadAlterLabel, postReadAlterSnapshot, postWriteAlterLabel } from "./altBoard/boardAlterContext";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("글쓰기·글 보기 문구", () => {
  test("한국어 문구는 전과 같은 글자", () => {
    expect(i18n.t("boards:compose.target", { who: i18n.t("boards:compose.targetAll") })).toBe("대상: 보드 전체 ›");
    expect(i18n.t("boards:compose.target", { who: i18n.t("boards:compose.targetCustom", { n: 3 }) })).toBe("대상: 지정 3명 ›");
    expect(i18n.t("boards:compose.htmlCode", { size: "2KB" })).toBe("HTML 코드 (2KB)");
    expect(i18n.t("boards:postView.attachCount", { n: 3 })).toBe("첨부 (3)");
    expect(i18n.t("boards:postView.surveyMeta", { q: 3, r: 5 })).toBe("3문항 · 5명 응답");
    expect(i18n.t("boards:postView.replyTo", { name: "김별" })).toBe("김별님 댓글에 단 답글");
    expect(i18n.t("boards:postView.replying", { name: "김별" })).toBe("김별님 댓글에 답글 다는 중");
  });

  test("Alter 화면 이름과 요약은 화면 언어와 상관없이 한국어", async () => {
    await i18n.changeLanguage("en");
    expect(postWriteAlterLabel("과학")).toBe("과학 · 문서");
    expect(postWriteAlterLabel(undefined)).toBe("문서 작성");
    expect(postReadAlterLabel("공지")).toBe("보드 글 · 공지");
    expect(postReadAlterLabel(undefined)).toBe("보드 글");
    const snap = postReadAlterSnapshot("과학", { title: "", content: "본문", isDraft: true }, [
      { authorName: "김별", createdAt: "2026-12-23T10:30:00.000Z", content: "좋아요" },
      { parentComment: "c1", content: "답" },
    ]);
    expect(snap.summary).toBe("보드 「과학」의 글 「제목 없음」(비공개 초안)");
    expect(snap.items[0]).toEqual({ title: "글", fields: { 본문: "본문" } });
    expect(snap.items[1]).toEqual({ title: "댓글 · 김별", fields: { 시각: localDateTimeText("2026-12-23T10:30:00.000Z"), 내용: "좋아요" } });
    expect(snap.items[2].title).toBe("답글 · 이름 없음");
    expect([snap.isPartial, snap.totalCount]).toEqual([false, 3]);
  });
});

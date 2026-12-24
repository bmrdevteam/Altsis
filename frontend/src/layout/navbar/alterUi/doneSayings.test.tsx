import i18n from "i18n";
import { resultOriginal, shownContent } from "./localNotice";
import { guideLinkName } from "./normalizeGuideLinks";

/**
 * 저장 뒤 한 줄은 서버가 실제로 한 일의 종류로 그린다(#2750). 전에는 종류가 없는 결과가 「도구 이름: saved.」로 떨어져
 * 승인을 취소했는데 「Approve course: saved.」, 지웠는데 「Delete board: saved.」가 됐다.
 */
describe("저장 뒤 한 줄 — 한 일의 종류(say.done.*)", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });
  const canceled = { content: "「수학」 수업을 승인을 취소했습니다.", contentSay: [{ parts: [{ key: "say.done.courseUnconfirmed", params: { n: 1, names: "수학" } }] }] };

  it("한국어 화면은 서버 글 그대로다", () => {
    expect(shownContent(canceled)).toBe(canceled.content);
  });

  it("영어 화면은 한 일을 말한다(승인 취소·삭제·보냄), 수는 단수·복수로", async () => {
    await i18n.changeLanguage("en");
    expect(shownContent(canceled)).toBe("Canceled approval of 1 course: 수학.");
    expect(resultOriginal(canceled)).toBe("");
    expect(shownContent({ content: "가", contentSay: [{ parts: [{ key: "say.done.courseConfirmed", params: { n: 2, names: "A, B" } }] }] })).toBe("Approved 2 courses: A, B.");
    expect(shownContent({ content: "가", contentSay: [{ parts: [{ key: "say.done.boardDeleted", params: { name: "Science", posts: 3, forms: 1, responses: 0 } }] }] })).toBe("Deleted the board “Science” (posts: 3, activities: 1, responses: 0).");
    expect(shownContent({ content: "가", contentSay: [{ parts: [{ key: "say.done.memoryRemoved", params: { storeSay: "say.word.store.personal", content: "tea" } }] }] })).toBe(`Deleted “tea” from ${i18n.t("alter:say.word.store.personal")}.`);
    expect(shownContent({ content: "가", contentSay: [{ parts: [{ key: "say.done.remindersSent", params: { form: "Trip", n: 1 } }] }] })).toMatch(/^Sent a response reminder to 1 person who hasn't responded to “Trip”\./);
    expect(shownContent({ content: "가", contentSay: [{ parts: [{ key: "say.done.reminders.delete", params: { n: 3 } }] }] })).toBe("Deleted 3 reminders.");
  });

  it("하지 못한 것이 글에 더 있으면(more) 원문을 펼쳐 볼 수 있다", async () => {
    await i18n.changeLanguage("en");
    const partial = { content: "결재 2건을 반려했습니다. 처리하지 못한 건: 홍길동(다른 사용자가 먼저 처리했습니다.).", contentSay: [{ parts: [{ key: "say.done.approvalsRejected", params: { n: 2 } }], more: true }] };
    expect(shownContent(partial)).toBe("Rejected 2 approval requests.");
    expect(resultOriginal(partial)).toBe(partial.content);
  });

  it("「응답 보기」 바로가기 글도 영어 화면에서 영어다", async () => {
    const link = { title: "「현장체험학습」 응답 보기", i18n: { key: "say.link.openResponses", params: { name: "현장체험학습" } } };
    expect(guideLinkName(link)).toBe(link.title);
    await i18n.changeLanguage("en");
    expect(guideLinkName(link)).toBe("View responses for “현장체험학습”");
  });
});

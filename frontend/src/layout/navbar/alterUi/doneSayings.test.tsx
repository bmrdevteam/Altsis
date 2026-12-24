import i18n from "i18n";
import { listPreviewShown } from "./askCard";
import { resultOriginal, shownContent } from "./localNotice";
import { guideLinkName } from "./normalizeGuideLinks";
import { sayText } from "./say";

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

  it("값이 문장부호로 끝나면 틀의 마침표를 겹쳐 붙이지 않는다(반려 카드 「…resubmit..」)", async () => {
    await i18n.changeLanguage("en");
    expect(sayText({ key: "say.note.rejectReason", params: { reason: "Please resubmit." } })).toBe("Reason for rejection: Please resubmit.");
    expect(sayText({ key: "say.note.rejectReason", params: { reason: "Please resubmit" } })).toBe("Reason for rejection: Please resubmit.");
    expect(sayText({ key: "say.note.rejectReason", params: { reason: "Is this the right date?" } })).toBe("Reason for rejection: Is this the right date?");
    expect(sayText({ key: "say.link.open", params: { name: "Notice." } })).toBe("Open “Notice.”");
  });

  it("수가 1이면 단수 틀을 쓴다(「1 people」「1 course(s)」)", async () => {
    await i18n.changeLanguage("en");
    expect(sayText({ key: "say.summary.remind", params: { n: 1, title: "Trip", board: "3-1", names: "Kim" } })).toBe("Send a response reminder to 1 person who has not submitted “Trip” (3-1): Kim.");
    expect(sayText({ key: "say.summary.remind", params: { n: 2, title: "Trip", board: "3-1", names: "Kim, Lee" } })).toContain("2 people who have not");
    expect(sayText({ key: "say.note.confirmLocks", params: { n: 1 } })).toMatch(/^1 course becomes confirmed/);
    expect(sayText({ key: "say.note.confirmLocks", params: { n: 3 } })).toMatch(/^3 courses become confirmed/);
  });

  it("대화 목록의 미리보기: 누른 단추의 서버 글은 영어 화면에서 그 단추 이름으로, 그 밖의 글은 그대로", async () => {
    expect(listPreviewShown("진행")).toBe("진행");
    await i18n.changeLanguage("en");
    expect(listPreviewShown("진행")).toBe(i18n.t("alter:askWord.planGo"));
    expect(listPreviewShown("에이전트로")).toBe(i18n.t("alter:askWord.handoffGo"));
    expect(listPreviewShown("알아서 정해 주세요")).toBe(i18n.t("alter:ask.decideForMe"));
    expect(listPreviewShown("진행 상황 알려 줘")).toBe("진행 상황 알려 줘");
    expect(listPreviewShown("이렇게 할까요?")).toBe("이렇게 할까요?"); // 물음은 단추가 아니다
    expect(listPreviewShown(undefined)).toBe("");
  });
});

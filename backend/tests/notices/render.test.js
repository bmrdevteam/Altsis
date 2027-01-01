/**
 * 저장된 알림을 받는 사람 언어로 그리기: 한국어는 저장된 글 그대로, 영어는 사전, 키가 없으면 저장된 글.
 */
import { fillNotice, lookupNotice, renderNotice } from "../../src/notices/render.js";
import { notices } from "../../src/notices/catalog.js";
import { recipientLocales } from "../../src/notices/recipientLocale.js";
import { Academy, User } from "../../src/models/index.js";

jest.mock("../../src/models/index.js", () => ({ Academy: { findOne: jest.fn() }, User: jest.fn() }));

const invited = notices.classInvited({ classTitle: "미적분", userName: "김하늘" });

describe("renderNotice", () => {
  test("한국어는 저장된 글 그대로다(사전을 거치지 않는다)", () => {
    const stored = { ...invited, title: "손으로 고친 제목" };
    expect(renderNotice(stored, "ko")).toEqual({
      category: "수업 초대",
      title: "손으로 고친 제목",
      description: "김하늘님이 「미적분」 수업에 초대하였습니다.",
    });
  });

  test("영어는 키와 값으로 사전에서 그린다", () => {
    expect(renderNotice(invited, "en")).toEqual({
      category: "Course invitation",
      title: 'You were invited to "미적분"',
      description: '김하늘 invited you to "미적분".',
    });
  });

  test("「N차 승인」은 영어에서 단계 번호로 나가고, 지은 이름은 그대로 나간다", () => {
    const form = { title: "체험학습 신청서" };
    const nth = notices.approvalStepApproved({ form, rowData: {}, actedLabel: "1차 승인", nextLabel: "2차 승인" });
    expect(renderNotice(nth, "en")).toEqual({
      category: "Approval",
      title: "체험학습 신청서 · Approval step 1 approved",
      description: "Next: waiting for approval step 2",
    });
    const named = notices.approvalStepApproved({ form, rowData: {}, actedLabel: "담임", nextLabel: undefined });
    expect(renderNotice(named, "en")).toEqual({
      category: "Approval",
      title: '체험학습 신청서 · "담임" step completed',
      description: "Next: waiting for the next approval",
    });
  });

  test("키가 없는 칸(옛 알림·사용자가 쓴 글)은 영어에서도 저장된 글이다", () => {
    const old = { category: "승인", title: "체험학습 · 승인됨", description: "수고하셨습니다" };
    expect(renderNotice(old, "en")).toEqual(old);
    const result = notices.approvalResult({ form: { title: "체험학습" }, rowData: {}, approved: false, reason: "서류 부족" });
    expect(renderNotice(result, "en")).toEqual({ category: "Approval", title: "체험학습 · Rejected", description: "서류 부족" });
  });

  test("사전에 없는 키는 저장된 글이다", () => {
    const unknown = { title: "저장된 제목", i18n: { title: { key: "no.such.key", params: {} }, category: { key: "cat" } } };
    expect(renderNotice(unknown, "en")).toEqual({ category: undefined, title: "저장된 제목", description: undefined });
  });

  test("값 끼우기: 없는 값은 빈 글, 값 속 중괄호는 다시 풀지 않는다", () => {
    expect(fillNotice("{{a}} and {{ b }}", { a: "{{b}}" })).toBe("{{b}} and ");
    expect(lookupNotice("en", "cat.board")).toBe("Board");
    expect(lookupNotice("en", "cat")).toBeUndefined();
    expect(lookupNotice("en", "__proto__")).toBeUndefined();
  });
});

describe("recipientLocales", () => {
  const academyQuery = (academy) => ({ select: () => ({ lean: async () => academy }) });
  const userFind = jest.fn();

  beforeEach(() => {
    userFind.mockReset();
    User.mockReturnValue({ find: userFind });
  });

  test("스위치가 꺼진 학원은 사용자를 읽지 않고 모두 한국어다", async () => {
    Academy.findOne.mockReturnValue(academyQuery({ i18nEnabled: false, defaultLocale: "en" }));
    const map = await recipientLocales("ac", ["u1", "u2"]);
    expect([...map]).toEqual([["u1", "ko"], ["u2", "ko"]]);
    expect(userFind).not.toHaveBeenCalled();
  });

  test("켜진 학원은 묶음 조회 한 번으로 사용자 설정 → 학원 기본값 순으로 정한다", async () => {
    Academy.findOne.mockReturnValue(academyQuery({ i18nEnabled: true, defaultLocale: "en" }));
    userFind.mockReturnValue({ select: () => ({ lean: async () => [{ _id: "u1", locale: "ko" }, { _id: "u2" }] }) });
    const map = await recipientLocales("ac", ["u1", "u2", "u1", null, "gone"]);
    expect([...map]).toEqual([["u1", "ko"], ["u2", "en"], ["gone", "en"]]);
    expect(userFind).toHaveBeenCalledTimes(1);
    expect(userFind).toHaveBeenCalledWith({ _id: { $in: ["u1", "u2", "gone"] } });
  });

  test("받는 사람이 없으면 아무것도 읽지 않는다", async () => {
    expect((await recipientLocales("ac", [])).size).toBe(0);
    expect(Academy.findOne).not.toHaveBeenCalled();
  });
});

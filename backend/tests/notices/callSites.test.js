/**
 * 알림을 만드는 호출부: 저장되는 글(category·title·description)은 종류 표로 옮기기 전과 같은 글자다.
 * 결재 알림 서비스는 직접 돌려 보고, 나머지 호출부는 손으로 쓴 글이 남지 않았는지 원본을 읽어 본다.
 */
import fs from "fs";
import path from "path";
import {
  sendApprovalActionNotifications,
  sendApprovalCancelNotifications,
} from "../../src/services/approvalActionNotify.js";
import { sendAutoNotification, isBoardNotificationEnabled } from "../../src/services/notifications.js";

jest.mock("../../src/services/notifications.js", () => ({
  sendAutoNotification: jest.fn(),
  isBoardNotificationEnabled: jest.fn(),
  withdrawApprovalRequestNotices: jest.fn(),
}));
jest.mock("../../src/log/logger.js", () => ({ logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } }));

const board = { school: "s1", name: "교무 보드" };
const form = { title: "체험학습 신청서", fields: [] };
const row = { _id: "r1", data: {}, _respondent: "u1", _respondentId: "kim", _respondentName: "김하늘" };
const fromUser = { _id: "u9", userId: "boss", userName: "박교감" };
const base = { academyId: "acad", board, form, row, fromUser };

const sent = () =>
  sendAutoNotification.mock.calls.map(([args]) => ({
    to: args.toUserList.map((u) => u.userId),
    type: args.notificationType,
    category: args.category,
    title: args.title,
    description: args.description,
  }));
const keys = () =>
  sendAutoNotification.mock.calls.map(([args]) =>
    Object.fromEntries(Object.entries(args.i18n || {}).map(([field, part]) => [field, part.key]))
  );

beforeEach(() => {
  sendAutoNotification.mockResolvedValue([]);
  isBoardNotificationEnabled.mockResolvedValue(true);
});

describe("결재 후 알림", () => {
  test("최종 반려: 사유는 쓴 글 그대로", async () => {
    await sendApprovalActionNotifications({
      ...base,
      result: { ok: true, finished: true, value: { overallStatus: "rejected" } },
      reason: "서류 부족",
    });
    expect(sent()).toEqual([
      { to: ["kim"], type: "altFormApprovalResult", category: "승인", title: "체험학습 신청서 · 반려됨", description: "서류 부족" },
    ]);
    expect(keys()).toEqual([{ category: "cat.approval", title: "approval.title.rejected" }]);
  });

  test("최종 승인", async () => {
    await sendApprovalActionNotifications({
      ...base,
      result: { ok: true, finished: true, value: { overallStatus: "approved" } },
    });
    expect(sent()).toEqual([
      { to: ["kim"], type: "altFormApprovalResult", category: "승인", title: "체험학습 신청서 · 승인됨", description: "" },
    ]);
  });

  test("중간 단계 승인: 제출자에게 진행, 다음 승인자에게 요청", async () => {
    await sendApprovalActionNotifications({
      ...base,
      result: {
        ok: true,
        finished: false,
        value: { currentStep: 1, steps: [{ label: "1차 승인" }, { label: "교장" }] },
        nextApprover: { user: "u2", userId: "lee", userName: "이바다" },
      },
    });
    expect(sent()).toEqual([
      { to: ["kim"], type: "altFormApprovalResult", category: "승인", title: "체험학습 신청서 · 「1차 승인」 단계 완료", description: "다음: 「교장」 단계 대기" },
      { to: ["lee"], type: "altFormApprovalRequest", category: "승인", title: "체험학습 신청서 · 승인 요청", description: "「교장」 단계의 결재가 필요합니다." },
    ]);
    expect(keys()).toEqual([
      { category: "cat.approval", title: "approval.title.stepApprovedNth", description: "approval.desc.nextWaiting" },
      { category: "cat.approval", title: "approval.title.request", description: "approval.desc.needed" },
    ]);
    expect(sendAutoNotification.mock.calls[1][0]).toMatchObject({ formName: "체험학습 신청서", boardName: "교무 보드" });
  });

  test("단계 이름이 없으면 기본 낱말로", async () => {
    await sendApprovalActionNotifications({
      ...base,
      result: {
        ok: true,
        finished: false,
        value: { currentStep: 1, steps: [{}, {}] },
        nextApprover: { user: "u2", userId: "lee", userName: "이바다" },
      },
    });
    expect(sent().map(({ title, description }) => [title, description])).toEqual([
      ["체험학습 신청서 · 이전 단계 완료", "다음 단계 결재 대기"],
      ["체험학습 신청서 · 승인 요청", "결재가 필요합니다."],
    ]);
    expect(keys()).toEqual([
      { category: "cat.approval", title: "approval.title.stepApprovedDefault", description: "approval.desc.nextWaitingDefault" },
      { category: "cat.approval", title: "approval.title.request", description: "approval.desc.neededDefault" },
    ]);
  });
});

describe("승인 취소 알림", () => {
  test("최종 승인 취소", async () => {
    await sendApprovalCancelNotifications({
      ...base,
      result: { ok: true, cancelled: true, reopenedFinal: true, restoredStepLabel: "교장" },
    });
    expect(sent()).toEqual([
      { to: ["kim"], type: "altFormApprovalResult", category: "승인", title: "체험학습 신청서 · 최종 승인 취소", description: "결재가 「교장」 단계로 돌아갔습니다." },
    ]);
    expect(keys()).toEqual([{ category: "cat.approval", title: "approval.title.approvalReopened", description: "approval.desc.returned" }]);
  });

  test("중간 단계 취소: 제출자에게 알리고 다음 승인자의 요청을 거둔다", async () => {
    await sendApprovalCancelNotifications({
      ...base,
      result: {
        ok: true,
        cancelled: true,
        restoredStepLabel: "",
        withdrawnApprover: { user: "u2", userId: "lee", userName: "이바다" },
        value: { currentStep: 0, steps: [{ label: "1차 승인" }, { label: "2차 승인" }] },
      },
    });
    expect(sent()).toEqual([
      { to: ["kim"], type: "altFormApprovalResult", category: "승인", title: "체험학습 신청서 · 이전 단계 취소", description: "결재가 이전 단계로 돌아갔습니다." },
      { to: ["lee"], type: "altFormApprovalRequest", category: "승인", title: "체험학습 신청서 · 승인 요청 철회", description: "「2차 승인」 단계의 결재 요청이 철회되었습니다." },
    ]);
    expect(keys()).toEqual([
      { category: "cat.approval", title: "approval.title.stepCancelledDefault", description: "approval.desc.returnedDefault" },
      { category: "cat.approval", title: "approval.title.requestWithdrawn", description: "approval.desc.withdrawnNth" },
    ]);
  });
});

test("알림을 만드는 호출부는 모두 종류 표를 쓴다(손으로 쓴 category·title·description이 없다)", () => {
  const src = path.join(process.cwd(), "src");
  const files = ["controllers", "services"].flatMap((dir) =>
    fs
      .readdirSync(path.join(src, dir))
      .filter((name) => name.endsWith(".js") && name !== "notifications.js")
      .map((name) => path.join(src, dir, name))
  );
  const calls = files.flatMap((file) =>
    [...fs.readFileSync(file, "utf8").matchAll(/(?:sendAutoNotification|\bnotify)\(\{[\s\S]*?\n\s*\}\);/g)].map(
      ([text]) => ({ file: path.basename(file), text })
    )
  );
  expect(calls.length).toBeGreaterThanOrEqual(22);
  const handWritten = calls.filter(
    ({ text }) => !/\.\.\.notices\.\w+\(/.test(text) || /^\s*(category|title|description):/m.test(text)
  );
  expect(handWritten.map(({ file }) => file)).toEqual([]);
});

/**
 * sendAutoNotification은 종류 표가 준 `i18n`을 저장된 글 옆에 그대로 저장한다. 없으면 칸을 만들지 않는다.
 */
import { sendAutoNotification } from "../../src/services/notifications.js";
import { notices } from "../../src/notices/catalog.js";
import { Notification, NotificationSetting } from "../../src/models/index.js";
import { emitDomainEvent } from "../../src/events/domainEvents.js";

jest.mock("../../src/models/index.js", () => ({
  Notification: jest.fn(),
  NotificationSetting: jest.fn(),
  School: jest.fn(),
}));
jest.mock("../../src/services/webPush.js", () => ({ sendWebPushesForNotifications: async () => {} }));
jest.mock("../../src/services/notificationEmail.js", () => ({ sendNotificationEmails: async () => {} }));
jest.mock("../../src/services/calendarEventNotify.js", () => ({ filterRecipientsBySettings: (list) => list }));
jest.mock("../../src/utils/webSocket.js", () => ({ getIoNotification: () => null }));
jest.mock("../../src/events/domainEvents.js", () => ({ emitDomainEvent: jest.fn() }));

const kim = { user: "u1", userId: "kim", userName: "김하늘" };
let inserted;

beforeEach(() => {
  inserted = [];
  Notification.mockReturnValue({
    insertMany: async (docs) => {
      inserted.push(...docs);
      return docs;
    },
  });
  NotificationSetting.mockReturnValue({ find: async () => [] });
});

test("종류 표가 만든 글과 키를 함께 저장한다 — 저장된 글은 한국어 그대로", async () => {
  const form = { title: "체험학습 신청서" };
  await sendAutoNotification({
    academyId: "acad",
    toUserList: [kim],
    notificationType: "altFormApprovalRequest",
    ...notices.approvalNeeded({ form, rowData: {}, stepLabel: "2차 승인" }),
    relatedEntity: { type: "altSheetRow", id: "r1" },
    formName: form.title,
  });
  expect(inserted).toHaveLength(1);
  expect(inserted[0]).toMatchObject({
    category: "승인",
    title: "체험학습 신청서 · 승인 요청",
    description: "「2차 승인」 단계의 결재가 필요합니다.",
    i18n: {
      category: { key: "cat.approval", params: {} },
      title: { key: "approval.title.request", params: { head: "체험학습 신청서" } },
      description: { key: "approval.desc.neededNth", params: { n: "2" } },
    },
  });
  // Alter로 가는 도메인 이벤트의 제목도 한국어 그대로다.
  expect(emitDomainEvent).toHaveBeenCalledWith(
    "approval_requested",
    expect.objectContaining({ title: "체험학습 신청서 · 승인 요청" })
  );
});

test("키가 없으면(사용자가 쓴 글·옛 호출) i18n 칸을 만들지 않는다", async () => {
  await sendAutoNotification({
    academyId: "acad",
    toUserList: [kim],
    notificationType: "reminder",
    title: "약 먹기",
    i18n: {},
  });
  expect(inserted[0]).not.toHaveProperty("i18n");
});

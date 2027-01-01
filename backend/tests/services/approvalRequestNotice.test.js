/** 결재를 마친 사람의 읽지 않은 「결재 요청」 알림은 거두고, 같은 제출에 차례가 남은 사람의 것은 둔다. */
import { sendApprovalActionNotifications } from "../../src/services/approvalActionNotify.js";

const mockState = { deleted: [], told: [] };
const mockQuery = (value) => ({ select: () => mockQuery(value), lean: async () => value });

jest.mock("../../src/models/index.js", () => ({
  __esModule: true,
  School: () => ({ findById: async () => null }), // 학교 알림이 꺼져 있어 새 알림은 가지 않는다
  Notification: () => ({
    find: (filter) => mockQuery([{ userId: filter.userId }]),
    deleteMany: async (filter) => mockState.deleted.push(filter),
  }),
}));

jest.mock("../../src/utils/webSocket.js", () => ({
  getIoNotification: () => ({ to: (room) => ({ emit: (name) => mockState.told.push([room, name]) }) }),
}));
jest.mock("../../src/services/webPush.js", () => ({}));
jest.mock("../../src/services/notificationEmail.js", () => ({}));

const approval = (userId, status) => ({
  version: 2, currentStep: 0, overallStatus: status,
  steps: [{ order: 0, label: "담임", approver: { user: "u1", userId }, status }],
});
const form = { fields: [{ _id: "f1", type: "approval" }, { _id: "f2", type: "approval" }, { _id: "f3", type: "text" }] };
const act = (data) =>
  sendApprovalActionNotifications({
    academyId: "a", board: { school: "s" }, form, row: { _id: "row1", data: new Map(Object.entries(data)) },
    fromUser: { userId: "t1" }, result: { ok: true, finished: true, value: data.f1 },
  });

beforeEach(() => Object.assign(mockState, { deleted: [], told: [] }));

test("결재하면 그 사람의 그 제출 알림만 거둔다", async () => {
  await act({ f1: approval("t1", "approved"), f2: approval("t2", "pending") });
  expect(mockState.deleted).toEqual([{
    type: "received", notificationType: "altFormApprovalRequest", checked: false, userId: "t1",
    "relatedEntity.type": "altSheetRow", "relatedEntity.id": "row1",
  }]);
  expect(mockState.told).toEqual([["a/t1", "checked"]]); // 다른 기기의 뱃지도 줄어든다
});

test("같은 제출의 다른 결재 칸이 아직 그 사람 차례면 그대로 둔다", async () => {
  await act({ f1: approval("t1", "approved"), f2: approval("t1", "pending") });
  expect(mockState.deleted).toEqual([]);
});

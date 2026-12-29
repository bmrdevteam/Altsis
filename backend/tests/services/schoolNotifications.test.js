/**
 * 학교 전체 알림 설정: 학교가 끄면 아무에게도 가지 않고, 켜면(또는 값이 없으면) 개인 설정을 따른다.
 */
import fs from "fs";
import path from "path";
import { sendAutoNotification } from "../../src/services/notifications.js";
import { buildRecipientList } from "../../src/services/scheduler.js";
import {
  parseSchoolNotificationPatch,
  schoolNotificationKeyOf,
} from "../../src/services/schoolNotifications.js";
import { Notification, NotificationSetting, School, User } from "../../src/models/index.js";

jest.mock("../../src/models/index.js", () => ({
  Academy: {},
  CalendarEvent: jest.fn(),
  Notification: jest.fn(),
  NotificationSetting: jest.fn(),
  Reminder: jest.fn(),
  School: jest.fn(),
  User: jest.fn(),
}));
jest.mock("../../src/_database/redis/index.js", () => ({ client: { v4: {} } }));
jest.mock("../../src/services/schedulerQueue.js", () => ({}));
jest.mock("../../src/services/webPush.js", () => ({ sendWebPushesForNotifications: async () => {} }));
jest.mock("../../src/services/notificationEmail.js", () => ({ sendNotificationEmails: async () => {} }));
jest.mock("../../src/utils/webSocket.js", () => ({ getIoNotification: () => null }));

const kim = { user: "u1", userId: "kim", userName: "김하늘" };
const lee = { user: "u2", userId: "lee", userName: "이바다" };

let inserted;
const setSchool = (school) => {
  const findById = jest.fn(() => ({ select: () => ({ lean: async () => school }) }));
  School.mockReturnValue({ findById });
  return findById;
};

beforeEach(() => {
  inserted = [];
  Notification.mockReturnValue({
    insertMany: async (docs) => {
      inserted.push(...docs);
      return docs;
    },
  });
  // 이바다는 수업 초대 알림을 스스로 껐다.
  NotificationSetting.mockReturnValue({
    find: async () => [{ user: "u2", userId: "lee", settings: { classInvitation: false } }],
  });
});

const invite = (extra = {}) =>
  sendAutoNotification({
    academyId: "acad",
    toUserList: [kim, lee],
    notificationType: "classInvitation",
    title: "수업에 초대되었습니다",
    relatedEntity: { type: "enrollment", id: "e1" },
    schoolId: "s1",
    ...extra,
  });

describe("보낼 때", () => {
  test("학교가 끄면 개인 설정과 상관없이 아무에게도 가지 않는다", async () => {
    const findById = setSchool({ notificationEvents: { classInvitation: false } });
    expect(await invite()).toEqual([]);
    expect(inserted).toHaveLength(0);
    expect(findById).toHaveBeenCalledWith("s1");
  });

  test("학교가 켜 두었거나 값이 없으면 개인 설정을 따른다", async () => {
    setSchool({ notificationEvents: { classInvitation: true } });
    await invite();
    setSchool({});
    await invite();
    expect(inserted.map((doc) => doc.userId)).toEqual(["kim", "kim"]);
  });

  test("활동 마감은 학교가 켜야 간다", async () => {
    const due = { notificationType: "formDeadline", relatedEntity: { type: "altForm", id: "f1" } };
    setSchool({});
    await invite(due);
    setSchool({ notificationEvents: { classInvitation: true } });
    await invite(due);
    expect(inserted).toHaveLength(0);
    setSchool({ notificationEvents: { formDeadline: true } });
    await invite(due);
    expect(inserted.map((doc) => doc.userId)).toEqual(["kim", "lee"]);
  });

  test("문서 발급 결재는 보드 결재와 다른 칸을 본다", async () => {
    setSchool({ notificationEvents: { docApproval: false } });
    const approval = { notificationType: "altFormApprovalRequest" };
    await invite({ ...approval, relatedEntity: { type: "docRequest", id: "d1" } });
    expect(inserted).toHaveLength(0);
    await invite({ ...approval, relatedEntity: { type: "alterConversation", id: "c1" } });
    expect(inserted).toHaveLength(2);
  });

  test("내가 나에게 거는 알림은 학교 설정을 보지 않는다", async () => {
    const findById = setSchool({});
    await invite({ notificationType: "reminder", relatedEntity: { type: "reminder", id: "r1" } });
    await invite({ notificationType: "scheduleStart", relatedEntity: { type: "calendarEvent", id: "c1" } });
    expect(findById).not.toHaveBeenCalled();
    expect(schoolNotificationKeyOf("alterSchedule", "alterConversation")).toBeNull();
    expect(schoolNotificationKeyOf("reminder", "altForm")).toBe("formReminder");
  });
});

describe("학교 일정", () => {
  const event = { user: "u1", school: "s1", scope: "school", notifySchool: true };
  beforeEach(() => {
    User.mockReturnValue({
      findById: async () => ({ _id: "u1", userId: "kim", userName: "김하늘" }),
      find: async () => [{ _id: "u2", userId: "lee", userName: "이바다" }],
    });
  });

  test("켜 두면 학교 사람 모두, 끄면 일정을 만든 사람만 받는다", async () => {
    setSchool({});
    expect((await buildRecipientList("acad", event)).map((u) => u.userId)).toEqual(["kim", "lee"]);
    setSchool({ notificationEvents: { schoolEvent: false } });
    expect((await buildRecipientList("acad", event)).map((u) => u.userId)).toEqual(["kim"]);
  });
});

describe("저장할 때", () => {
  test("보낸 칸만 바꾸고 모르는 칸은 버린다", () => {
    expect(
      parseSchoolNotificationPatch({
        notificationEvents: { classApproval: false, chatMessage: false },
        boardNotificationEvents: { newPost: true },
      })
    ).toEqual({
      set: { "notificationEvents.classApproval": false, "boardNotificationEvents.newPost": true },
    });
    expect(parseSchoolNotificationPatch({}).set).toEqual({});
    expect(parseSchoolNotificationPatch(undefined).set).toEqual({});
  });

  test("켜기·끄기가 아닌 값은 받지 않는다", () => {
    expect(parseSchoolNotificationPatch({ notificationEvents: { schoolEvent: "off" } })).toEqual({
      invalid: "notificationEvents.schoolEvent",
    });
  });
});

test("학교 설정을 따르는 알림을 보내는 곳은 모두 학교를 넘긴다", () => {
  const src = path.join(process.cwd(), "src");
  const files = ["controllers", "services"].flatMap((dir) =>
    fs
      .readdirSync(path.join(src, dir))
      .filter((name) => name.endsWith(".js"))
      .map((name) => path.join(src, dir, name))
  );
  const governed = /notificationType: "(class\w+)"|type: "docRequest"|type: "altForm"/;
  const calls = files.flatMap((file) =>
    [...fs.readFileSync(file, "utf8").matchAll(/(?:sendAutoNotification|notify)\(\{[\s\S]*?\n\s*\}\);/g)]
      .map(([text]) => ({ file: path.basename(file), text }))
      .filter(({ text }) => governed.test(text))
  );
  expect(calls.length).toBeGreaterThanOrEqual(7);
  expect(calls.filter(({ text }) => !/\bschoolId:/.test(text)).map(({ file }) => file)).toEqual([]);
});

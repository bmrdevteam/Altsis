import {
  isOffAtSchool,
  isSchoolNotificationOn,
  SCHOOL_NOTIFICATION_SECTIONS,
} from "./schoolNotifications";

const itemOf = (key: string) =>
  SCHOOL_NOTIFICATION_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.key === key
  )!;

describe("학교 전체 알림", () => {
  test("값이 없으면 보드 알림은 꺼짐, 나머지는 켜짐", () => {
    expect(isSchoolNotificationOn({}, itemOf("newPost"))).toBe(false);
    expect(isSchoolNotificationOn({}, itemOf("classInvitation"))).toBe(true);
    expect(
      isSchoolNotificationOn(
        { notificationEvents: { classInvitation: false } },
        itemOf("classInvitation")
      )
    ).toBe(false);
  });

  test("활동 마감은 학교가 켜야 온다", () => {
    expect(isSchoolNotificationOn({}, itemOf("formDeadline"))).toBe(false);
    expect(isOffAtSchool({}, "formDeadline")).toBe(true);
    const on = { notificationEvents: { formDeadline: true } };
    expect(isSchoolNotificationOn(on, itemOf("formDeadline"))).toBe(true);
    expect(isOffAtSchool(on, "formDeadline")).toBe(false);
  });

  test("학교가 끈 유형만 개인 설정에서 꺼짐으로 보인다", () => {
    expect(isOffAtSchool(undefined, "newPost")).toBe(false);
    expect(isOffAtSchool({}, "classApproval")).toBe(false);
    expect(
      isOffAtSchool({ notificationEvents: { classApproval: false } }, "classApproval")
    ).toBe(true);
    expect(isOffAtSchool({}, "newPost")).toBe(true);
  });

  test("결재는 보드와 문서가 둘 다 꺼졌을 때만 꺼짐", () => {
    expect(isOffAtSchool({}, "altFormApprovalRequest")).toBe(false);
    expect(
      isOffAtSchool({ notificationEvents: { docApproval: false } }, "altFormApprovalRequest")
    ).toBe(true);
  });

  test("내가 나에게 거는 알림과 채팅은 학교가 정하지 않는다", () => {
    const allOff = { notificationEvents: { schoolEvent: false, formReminder: false } };
    expect(isOffAtSchool(allOff, "scheduleStart")).toBe(false);
    expect(isOffAtSchool(allOff, "reminder")).toBe(false);
    expect(isOffAtSchool(allOff, "chatMessage")).toBe(false);
  });
});

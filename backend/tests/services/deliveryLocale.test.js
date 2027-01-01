/**
 * 푸시·이메일을 받는 사람의 언어로(#2687).
 * - 한국어 받는 사람과 스위치(i18nEnabled)가 꺼진 학원은 옮기기 전과 같은 바이트를 받는다 — 이름이 "[ko]"로 시작하는 시험.
 *   그 기대값(글자·해시)은 옮기기 전 코드의 출력에서 뽑았다.
 * - 영어 받는 사람은 `i18n` 키가 있는 글만 영어로, 사용자가 쓴 글·키 없는 글은 저장된 그대로 받는다.
 */
import crypto from "crypto";
import nodemailer from "nodemailer";
import { Academy, NotificationSetting, PushSubscription, User } from "../../src/models/index.js";
import { getPlatformSettings } from "../../src/services/platformSettings.js";
import {
  getAppBadgeCount,
  loadSubscriptionsByUser,
  runWithConcurrency,
  sendToSubscriptions,
} from "../../src/services/webPushSend.js";
import {
  sendChatWebPushes,
  sendTestWebPush,
  sendWebPushesForNotifications,
} from "../../src/services/webPush.js";
import {
  buildNotificationEmail,
  sendNotificationEmails,
  sendPlatformTestEmail,
  sendTestEmailToAddress,
} from "../../src/services/notificationEmail.js";
import { buildResetEmail, requestPasswordReset } from "../../src/services/passwordReset.js";
import { notices } from "../../src/notices/catalog.js";

jest.mock("web-push", () => ({ __esModule: true, default: { setVapidDetails: jest.fn() } }));
jest.mock("nodemailer", () => ({ __esModule: true, default: { createTransport: jest.fn() } }));
jest.mock("../../src/services/platformSettings.js", () => ({ getPlatformSettings: jest.fn() }));
jest.mock("../../src/services/webPushSend.js", () => ({
  PUSH_CONCURRENCY: 4,
  getAppBadgeCount: jest.fn(),
  loadSubscriptionsByUser: jest.fn(),
  runWithConcurrency: jest.fn(),
  sendToSubscriptions: jest.fn(),
}));
jest.mock("../../src/models/index.js", () => {
  const model = () => jest.fn();
  return {
    Academy: { findOne: jest.fn() },
    AltForm: model(),
    AltSheetRow: model(),
    Board: model(),
    Enrollment: model(),
    NotificationSetting: model(),
    Post: model(),
    PushSubscription: model(),
    User: model(),
  };
});

const sha = (value) => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
/** mongoose 질의 흉내: await 할 수 있고 select·lean을 이어 붙일 수 있다. */
const query = (result) => {
  const promise = Promise.resolve(result);
  promise.select = () => query(result);
  promise.lean = () => query(result);
  return promise;
};

const KO = "u-ko";
const EN = "u-en";
const USERS = [
  { _id: KO, userId: "ko.kim", email: "ko@school.org", schools: [{ schoolId: "hs" }], locale: "ko" },
  { _id: EN, userId: "en.lee", email: "en@school.org", schools: [{ schoolId: "hs" }], locale: "en" },
];
const SMTP = { host: "smtp.school.org", port: 587, user: "mail@school.org", pass: "pw", from: "mail@school.org" };

let academy;
let pushes;
let mails;
let userFinds;

const invited = (userKey, _id) => ({
  _id,
  user: userKey,
  userId: USERS.find((user) => user._id === userKey).userId,
  notificationType: "classInvitation",
  ...notices.classInvited({ classTitle: "미적분", userName: "김하늘" }),
});
const payloadOf = (userId) => JSON.parse(pushes.find((push) => push.userId === userId).payload);

beforeEach(() => {
  process.env["VAPID_PUBLIC_KEY"] = "pub";
  process.env["VAPID_PRIVATE_KEY"] = "priv";
  process.env["URL"] = "https://app.example";
  academy = { academyId: "acad", i18nEnabled: true, defaultLocale: "ko", emailNotifyEnabled: true, emailSmtpSource: "academy", emailSmtp: SMTP };
  pushes = [];
  mails = [];
  userFinds = 0;

  Academy.findOne.mockImplementation(() => query(academy));
  getPlatformSettings.mockResolvedValue({});
  User.mockImplementation(() => ({
    find: (filter) => {
      userFinds += 1;
      const ids = (filter?._id?.$in || []).map(String);
      return query(USERS.filter((user) => ids.includes(user._id)));
    },
    findById: (id) => query(USERS.find((user) => user._id === String(id)) || null),
  }));
  NotificationSetting.mockImplementation(() => ({
    find: () => query(USERS.map((user) => ({ user: user._id, userId: user.userId, settings: { webPushEnabled: true } }))),
    findOne: () => query({ settings: { webPushEnabled: true } }),
  }));
  PushSubscription.mockImplementation(() => ({ find: () => query([{ endpoint: "e" }]) }));
  loadSubscriptionsByUser.mockImplementation(async (_academyId, ids) => new Map(ids.map((id) => [String(id), [{ endpoint: "e" }]])));
  getAppBadgeCount.mockResolvedValue(2);
  runWithConcurrency.mockImplementation(async (items, _limit, worker) => {
    for (const item of items) await worker(item);
  });
  sendToSubscriptions.mockImplementation(async (_academyId, _subs, payload, userId) => {
    pushes.push({ payload, userId });
    return 1;
  });
  nodemailer.createTransport.mockImplementation(() => ({ sendMail: async (mail) => mails.push(mail) }));
});

describe("알림 푸시", () => {
  const KO_PAYLOAD =
    '{"title":"「미적분」 수업에 초대되었습니다","body":"김하늘님이 「미적분」 수업에 초대하였습니다.","url":"https://app.example/acad/hs/?openNotification=n1","tag":"classInvitation:n1","notificationType":"classInvitation","badgeCount":2}';

  test("[ko] 한국어 받는 사람은 저장된 글 그대로(바이트 같음)", async () => {
    await sendWebPushesForNotifications({ academyId: "acad", notifications: [invited(KO, "n1")] });
    expect(pushes).toEqual([{ payload: KO_PAYLOAD, userId: "ko.kim" }]);
  });

  test("[ko] 스위치가 꺼진 학원은 영어 사용자도 저장된 글 그대로", async () => {
    academy.i18nEnabled = false;
    await sendWebPushesForNotifications({ academyId: "acad", notifications: [invited(EN, "n1")] });
    expect(pushes).toEqual([{ payload: KO_PAYLOAD, userId: "en.lee" }]);
  });

  test("[ko] 설명이 빈 알림의 예비 문구", async () => {
    const bare = { _id: "n3", user: KO, userId: "ko.kim", notificationType: "reminder", title: "", description: "  " };
    await sendWebPushesForNotifications({ academyId: "acad", notifications: [bare] });
    expect(pushes[0].payload).toBe(
      '{"title":"Altsis","body":"알림을 확인하려면 탭하세요.","url":"https://app.example/acad/hs/?openNotification=n3","tag":"reminder:n3","notificationType":"reminder","badgeCount":2}'
    );
  });

  test("한 알림에 ko·en 받는 사람이 섞이면 각자 언어로, 언어 조회는 묶음 한 번", async () => {
    await sendWebPushesForNotifications({ academyId: "acad", notifications: [invited(KO, "n1"), invited(EN, "n2")] });
    expect(payloadOf("ko.kim")).toMatchObject({ title: "「미적분」 수업에 초대되었습니다", body: "김하늘님이 「미적분」 수업에 초대하였습니다." });
    expect(payloadOf("en.lee")).toMatchObject({ title: 'You were invited to "미적분"', body: '김하늘 invited you to "미적분".' });
    expect(Academy.findOne).toHaveBeenCalledTimes(1);
    expect(userFinds).toBe(1);
  });

  test("스위치가 꺼진 학원은 사용자 언어를 읽지 않는다", async () => {
    academy.i18nEnabled = false;
    await sendWebPushesForNotifications({ academyId: "acad", notifications: [invited(KO, "n1"), invited(EN, "n2")] });
    expect(payloadOf("en.lee").title).toBe("「미적분」 수업에 초대되었습니다");
    expect(userFinds).toBe(0);
  });

  test("i18n 없는 알림과 사용자가 쓴 글은 영어 사용자에게도 그대로, 빈 본문은 서버가 영어로 채운다", async () => {
    const written = { _id: "n1", user: EN, userId: "en.lee", notificationType: "reminder", ...notices.reminder({ title: "약 먹기", memo: "" }) };
    await sendWebPushesForNotifications({ academyId: "acad", notifications: [written] });
    expect(payloadOf("en.lee")).toMatchObject({ title: "약 먹기", body: "Tap to view this notification." });

    pushes = [];
    const old = { _id: "n2", user: EN, userId: "en.lee", notificationType: "newPost", title: "[새 게시글] 소풍", description: "공지에 새 게시글이 등록되었습니다." };
    await sendWebPushesForNotifications({ academyId: "acad", notifications: [old] });
    expect(payloadOf("en.lee")).toMatchObject({ title: "[새 게시글] 소풍", body: "공지에 새 게시글이 등록되었습니다." });
  });
});

describe("채팅 푸시", () => {
  const recipients = USERS.map((user) => ({ user: user._id, userId: user.userId }));

  test("[ko] 제목·본문이 없을 때의 예비 문구", async () => {
    await sendChatWebPushes({ academyId: "acad", recipients: [recipients[0]], title: "", body: " ", roomId: "r1" });
    expect(pushes[0].payload).toBe(
      '{"title":"새 메시지","body":"새 채팅 메시지가 있습니다.","url":"https://app.example/acad/hs/?chatRoom=r1","tag":"chatMessage:r1","notificationType":"chatMessage","badgeCount":2}'
    );
  });

  test("[ko] 보낸 사람이 쓴 글만 나가면 그대로이고 언어를 읽지 않는다", async () => {
    await sendChatWebPushes({ academyId: "acad", recipients, title: "김하늘", body: "안녕하세요", roomId: "r1" });
    expect(pushes.map((push) => JSON.parse(push.payload))).toEqual(
      ["ko.kim", "en.lee"].map(() => expect.objectContaining({ title: "김하늘", body: "안녕하세요" }))
    );
    expect(Academy.findOne).not.toHaveBeenCalled();
  });

  test("예비 문구와 제목 함수는 받는 사람 언어로", async () => {
    await sendChatWebPushes({ academyId: "acad", recipients, title: "", body: "", roomId: "r1" });
    expect(payloadOf("ko.kim")).toMatchObject({ title: "새 메시지", body: "새 채팅 메시지가 있습니다." });
    expect(payloadOf("en.lee")).toMatchObject({ title: "New message", body: "You have a new chat message." });
    expect(Academy.findOne).toHaveBeenCalledTimes(1);

    pushes = [];
    await sendChatWebPushes({ academyId: "acad", recipients, title: (locale) => `<${locale}>`, body: "글", roomId: "r1" });
    expect(payloadOf("ko.kim").title).toBe("<ko>");
    expect(payloadOf("en.lee").title).toBe("<en>");
  });
});

describe("테스트 푸시", () => {
  beforeEach(() => jest.spyOn(Date, "now").mockReturnValue(1700000000000));
  afterEach(() => jest.restoreAllMocks());

  test("[ko] 한국어 사용자", async () => {
    await sendTestWebPush("acad", USERS[0]);
    expect(pushes[0].payload).toBe(
      '{"title":"Altsis 테스트 알림","body":"잠금화면 알림이 정상적으로 설정되었습니다.","url":"https://app.example/acad/hs/","tag":"test:1700000000000","notificationType":"reminder","badgeCount":2}'
    );
  });

  test("[ko] 스위치가 꺼진 학원의 영어 사용자", async () => {
    academy.i18nEnabled = false;
    await sendTestWebPush("acad", USERS[1]);
    expect(JSON.parse(pushes[0].payload)).toMatchObject({ title: "Altsis 테스트 알림", body: "잠금화면 알림이 정상적으로 설정되었습니다." });
  });

  test("영어 사용자", async () => {
    await sendTestWebPush("acad", USERS[1]);
    expect(JSON.parse(pushes[0].payload)).toMatchObject({ title: "Altsis test notification", body: "Lock screen notifications are set up correctly." });
  });
});

describe("알림 이메일", () => {
  const koMail = () =>
    buildNotificationEmail({
      title: "「미적분」 수업에 초대되었습니다",
      description: "김하늘님이 「미적분」 수업에 초대하였습니다.",
      url: "https://app.example/acad/hs/?openNotification=n1",
      category: "수업 초대",
    });

  test("[ko] 틀의 한국어 출력은 옮기기 전과 같은 바이트다", () => {
    const full = buildNotificationEmail({
      title: "좋습니다! · 승인 요청",
      description: "조은길님이 「1차 승인」승인을 요청했습니다.\n둘째 줄 <b>",
      url: "https://app.example/open?a=1&b=2",
      category: "승인",
      context: { schoolName: "별무리 고등학교", boardName: "전자문서시스템", formTitle: "테스트" },
    });
    expect(sha(full)).toBe("9aaa8ca7fde3582376adffc132e382f89d07ed596e4b5bec5fa95cec0a971ec9");
    expect(sha(buildNotificationEmail({}))).toBe("2748e357218c10d465c27f2d920a02ec5430932790c16ca8a5a39f8089c2f8fa");
    expect(sha(buildNotificationEmail({ title: "알림", description: "", url: "https://app.example/x", category: "" }))).toBe(
      "ae1a958000ebad2f33ad43c9de29379f89b450fe1d547d49f7ebdb510afc2a73"
    );
    expect(sha(koMail())).toBe("55b4697398f460c5e06f35a63c9a55fc351d0222f698923f07122744cbebf057");
  });

  test("[ko] 한국어 받는 사람과 스위치 꺼진 학원의 영어 사용자는 같은 메일을 받는다", async () => {
    await sendNotificationEmails({ academyId: "acad", notifications: [invited(KO, "n1")] });
    academy.i18nEnabled = false;
    await sendNotificationEmails({ academyId: "acad", notifications: [invited(EN, "n1")] });
    const { subject, text, html } = mails[0];
    expect(sha({ subject, text, html })).toBe("55b4697398f460c5e06f35a63c9a55fc351d0222f698923f07122744cbebf057");
    expect(mails[1]).toEqual({ ...mails[0], to: "en@school.org" });
  });

  test("ko·en 받는 사람이 섞이면 각자 언어로, 학원은 한 번만 읽는다", async () => {
    const result = await sendNotificationEmails({ academyId: "acad", notifications: [invited(KO, "n1"), invited(EN, "n2")] });
    expect(result).toEqual({ sent: 2 });
    const [ko, en] = mails;
    expect(ko).toMatchObject({ to: "ko@school.org", ...koMail() });
    expect(en.to).toBe("en@school.org");
    expect(en.subject).toBe('You were invited to "미적분"');
    expect(en.text).toBe('You were invited to "미적분"\n\n김하늘 invited you to "미적분".\n\nhttps://app.example/acad/hs/?openNotification=n2');
    expect(en.html).toContain('<html lang="en">');
    expect(en.html).toContain(">Course invitation</td>");
    expect(en.html).toContain(">Open in app</a>");
    expect(en.html).toContain("This email is an Altsis notification.");
    expect(en.html.replace(/미적분|김하늘/g, "")).not.toMatch(/[가-힣]/);
    expect(Academy.findOne).toHaveBeenCalledTimes(1);
    expect(userFinds).toBe(1);
  });

  test("사용자가 쓴 글과 i18n 없는 알림은 영어 메일에서도 그대로, 틀만 영어", async () => {
    const written = { _id: "n1", user: EN, userId: "en.lee", notificationType: "reminder", ...notices.reminder({ title: "약 먹기", memo: "저녁 식후" }) };
    const old = { _id: "n2", user: EN, userId: "en.lee", notificationType: "boardInvitation", category: "보드", title: "공지 보드에 초대되었습니다", description: "" };
    await sendNotificationEmails({ academyId: "acad", notifications: [written, old] });
    expect(mails[0].subject).toBe("약 먹기");
    expect(mails[0].text).toContain("저녁 식후");
    expect(mails[0].html).toContain(">Reminder</td>");
    expect(mails[1].subject).toBe("공지 보드에 초대되었습니다");
    expect(mails[1].html).toContain(">보드</td>");
    expect(mails[1].html).toContain(">Open in app</a>");
  });

  test("양식 알림의 학교·보드·양식 이름표는 받는 사람 언어로", () => {
    const built = buildNotificationEmail({ title: "t", context: { schoolName: "별무리", boardName: "문서", formTitle: "신청서" }, locale: "en" });
    expect(built.text).toBe("t\n\nSchool: 별무리\nBoard: 문서\nForm: 신청서");
  });
});

describe("테스트 메일", () => {
  test("[ko] 한국어 사용자·사용자 없이 부른 경우·스위치 꺼진 학원은 옮기기 전과 같은 바이트다", async () => {
    await sendTestEmailToAddress("acad", "a@school.org", { locale: "ko" });
    await sendTestEmailToAddress("acad", "a@school.org");
    academy.i18nEnabled = false;
    await sendTestEmailToAddress("acad", "a@school.org", { locale: "en" });
    for (const { subject, text, html } of mails) {
      expect(sha({ subject, text, html })).toBe("7b7ee9f2ab640add0583a72ea7ad8477386e57d15cc87496f2cbc769f6ca915c");
    }
    expect(mails).toHaveLength(3);
  });

  test("영어 사용자", async () => {
    await sendTestEmailToAddress("acad", "a@school.org", { locale: "en" });
    expect(mails[0].subject).toBe("[Altsis] Email notification test");
    expect(mails[0].text).toBe("[Altsis] Email notification test\n\nAcademy email notifications are set up correctly. This is a test email.");
    expect(mails[0].html).toContain(">Test</td>");
    expect(mails[0].html).not.toMatch(/[가-힣]/);
  });
});

describe("소유자 기본 메일 테스트", () => {
  const smtp = { host: "smtp.example", user: "u", pass: "p" };

  test("[ko] 언어 없이 부르거나 한국어면 옮기기 전과 같은 메일이다", async () => {
    await sendPlatformTestEmail(smtp, "a@school.org");
    await sendPlatformTestEmail(smtp, "a@school.org", "ko");
    const before = buildNotificationEmail({
      title: "[Altsis] 기본 메일 테스트",
      description: "소유자 기본 메일 서버가 정상적으로 설정되었습니다. 이 메일은 테스트 발송입니다.",
      category: "테스트",
    });
    for (const { subject, text, html } of mails) expect({ subject, text, html }).toEqual(before);
    expect(mails).toHaveLength(2);
  });

  test("영어 소유자", async () => {
    await sendPlatformTestEmail(smtp, "a@school.org", "en");
    expect(mails[0].subject).toBe("[Altsis] Default mail test");
    expect(mails[0].html).toContain(">Test</td>");
    expect(mails[0].html).not.toMatch(/[가-힣]/);
  });
});

describe("비밀번호 재설정 메일", () => {
  const send = async (user, mailerAcademy) => {
    const sent = [];
    const data = new Map();
    await requestPasswordReset({
      academyId: "acad",
      userId: "ys.kim",
      origin: "https://altsis.example/",
      findUser: async () => ({ _id: "u1", userName: "김영수", email: "ys@example.com", ...user }),
      findMailer: async () => ({ academyName: "별무리", academy: mailerAcademy, send: async (mail) => sent.push(mail) }),
      store: { putIfAbsent: async () => true, put: async (key, value) => data.set(key, value) },
      makeToken: () => "a".repeat(64),
    });
    return sent[0];
  };
  const LINK = `https://altsis.example/acad/reset-password?token=${"a".repeat(64)}`;

  test("[ko] 틀의 한국어 출력은 옮기기 전과 같은 바이트다", () => {
    expect(sha(buildResetEmail({ academyName: "별무리", userName: "<b>김영수</b>", link: "https://a.b/acad/reset-password?token=x&y=1" }))).toBe(
      "b5264add79a40e49db33493891771f2ad4f8df4fc6d0068610bb888d06d176f5"
    );
    expect(sha(buildResetEmail({ link: "https://a.b/x" }))).toBe("4e431ffaae887aca14e888e62505493514b44d3342a8ab52387d51b4576992c9");
  });

  test("[ko] 한국어 사용자, 학원 정보가 없는 경우, 스위치 꺼진 학원의 영어 사용자는 한국어 메일", async () => {
    const expected = {
      to: "ys@example.com",
      subject: "[별무리] 비밀번호 다시 정하기",
      text: `김영수님, 아래 주소에서 새 비밀번호를 정할 수 있습니다.\n\n${LINK}\n\n주소는 30분 동안 한 번만 쓸 수 있습니다. 요청한 적이 없다면 이 메일을 무시하세요.`,
      html: `<p>김영수님, 아래 주소에서 새 비밀번호를 정할 수 있습니다.</p><p><a href="${LINK}">새 비밀번호 정하기</a></p><p>주소는 30분 동안 한 번만 쓸 수 있습니다. 요청한 적이 없다면 이 메일을 무시하세요.</p>`,
    };
    expect(await send({ locale: "ko" }, { i18nEnabled: true })).toEqual(expected);
    expect(await send({ locale: "en" }, undefined)).toEqual(expected);
    expect(await send({ locale: "en" }, { i18nEnabled: false, defaultLocale: "en" })).toEqual(expected);
  });

  test("영어 사용자(스위치 켠 학원)는 영어 메일, 언어를 고르지 않았으면 학원 기본 언어", async () => {
    const expected = {
      to: "ys@example.com",
      subject: "[별무리] Reset your password",
      text: `Hi 김영수, you can set a new password at the link below.\n\n${LINK}\n\nThe link works once, for 30 minutes. If you did not request this, ignore this email.`,
      html: `<p>Hi 김영수, you can set a new password at the link below.</p><p><a href="${LINK}">Set a new password</a></p><p>The link works once, for 30 minutes. If you did not request this, ignore this email.</p>`,
    };
    expect(await send({ locale: "en" }, { i18nEnabled: true })).toEqual(expected);
    expect(await send({}, { i18nEnabled: true, defaultLocale: "en" })).toEqual(expected);
  });
});

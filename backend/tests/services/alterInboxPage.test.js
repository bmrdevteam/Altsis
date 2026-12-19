/**
 * 요청 한 건 페이지(메일 알림 + 페이지, 2026-12-19): 주소 비밀 모양·해시, 페이지 칸을 도구 입력으로, 알림 메일 내용,
 * 새 요청 알림(웹훅 + 본인 메일). DB 없이 본다(저장 경로는 alterInboxDb.test.js).
 */
import crypto from "crypto";
import { hashPageToken, newPageToken, pagePath, parsePageToken } from "../../src/services/alterInboxToken.js";
import { pagePayload } from "../../src/services/alterInboxPage.js";
import { inboxMailContent, sendInboxMail } from "../../src/services/alterInboxMail.js";
import { notifyNewRequest, postWake } from "../../src/services/alterInboxWake.js";

describe("inbox page token", () => {
  beforeEach(() => {
    process.env.ENCKEY_S = crypto.randomBytes(32).toString("base64");
  });
  afterEach(() => {
    delete process.env.ENCKEY_S;
  });

  test("a new token parses back to its academy and only its hash is stored", () => {
    const { token, stored } = newPageToken("eval");
    expect(parsePageToken(token)).toEqual({ academyId: "eval", token });
    expect(stored.pageTokenHash).toBe(hashPageToken(token));
    expect(stored.pageToken).not.toBe(token);
    expect(pagePath(token)).toBe(`/inbox/${token}`);
  });

  test("other shapes are refused", () => {
    expect(parsePageToken("altsis_mcp_eval." + "a".repeat(64))).toBeNull();
    expect(parsePageToken("altsis_irq_eval.short")).toBeNull();
    expect(parsePageToken("altsis_irq_../x." + "a".repeat(64))).toBeNull();
    expect(parsePageToken(null)).toBeNull();
  });
});

describe("inbox page fields", () => {
  test("a document needs a body; an activity needs a JSON object", () => {
    expect(pagePayload("document", { title: " 안내 ", content: "본문" })).toEqual({ payload: { title: "안내", content: "본문" } });
    expect(pagePayload("document", { title: "안내", content: "  " }).error).toContain("본문");
    expect(pagePayload("activity", { json: '{"title":"퀴즈"}' })).toEqual({ payload: { title: "퀴즈" } });
    expect(pagePayload("activity", { json: "[1]" }).error).toContain("객체");
    expect(pagePayload("activity", { json: "{" }).error).toContain("JSON");
  });
});

describe("inbox mail", () => {
  test("the mail carries the masked request, the page address and how to answer", () => {
    const mail = inboxMailContent({ kind: "document", title: "가정통신문", brief: "학생 학부모님께", url: "https://x/inbox/t" });
    expect(mail.title).toContain("가정통신문");
    expect(mail.description).toContain("학생 학부모님께");
    expect(mail.description).toContain("「본문」");
    expect(mail.url).toBe("https://x/inbox/t");
  });

  test("goes only to the teacher's own address, and only when academy mail is on", async () => {
    const sent = [];
    const deps = {
      loadAcademySmtp: async () => ({ academy: { emailNotifyEnabled: true }, smtp: { host: "h" } }),
      findUser: async () => ({ email: "t@example.com" }),
      sendMail: async (smtp, mail) => sent.push(mail),
    };
    expect(await sendInboxMail("eval", "u1", { kind: "document", title: "안내", brief: "b", url: "https://x" }, deps)).toEqual({ sent: true });
    expect(sent[0].to).toBe("t@example.com");
    const off = await sendInboxMail("eval", "u1", { kind: "document" }, { ...deps, loadAcademySmtp: async () => ({ academy: { emailNotifyEnabled: false }, smtp: {} }) });
    expect(off).toEqual({ sent: false, reason: "EMAIL_NOTIFY_DISABLED" });
    const inactive = await sendInboxMail("eval", "u1", { kind: "document" }, { ...deps, findUser: async () => ({ email: "t@example.com", isActive: false }) });
    expect(inactive.sent).toBe(false);
  });
});

describe("new request notice", () => {
  test("the webhook carries the page address; mail goes only when the person turned it on", async () => {
    const bodies = [];
    await postWake({ url: "https://hooks.example/run" }, { requestId: "req_1", kind: "document", pageUrl: "https://x/inbox/t" }, async (url, opts) => {
      bodies.push(JSON.parse(opts.body));
      return { status: 200 };
    });
    expect(bodies[0].pageUrl).toBe("https://x/inbox/t");
    const mails = [];
    const notes = [];
    const deps = {
      post: async () => ({ status: 200 }),
      sleep: async () => {},
      noteWake: async (...args) => notes.push(args[3]),
      sendInboxMail: async (...args) => {
        mails.push(args[2]);
        return { sent: true };
      },
    };
    const request = { requestId: "req_1", kind: "document", title: "안내", brief: "b", pageUrl: "https://x/inbox/t" };
    expect(await notifyNewRequest("eval", "u1", request, { ...deps, setting: { webhookUrl: "https://hooks.example/run", emailNotify: true } })).toEqual({ webhook: "sent", mail: "sent" });
    expect(mails[0].url).toBe("https://x/inbox/t");
    expect(notes).toContain("mail:sent");
    mails.length = 0;
    expect(await notifyNewRequest("eval", "u1", request, { ...deps, setting: { emailNotify: false } })).toEqual({ webhook: "none", mail: "off" });
    expect(mails).toEqual([]);
  });
});

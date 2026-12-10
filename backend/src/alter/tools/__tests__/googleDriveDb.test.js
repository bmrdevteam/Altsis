/**
 * 구글 드라이브 연결과 도구: 연결 범위(drive.file), 고른 파일 목록(구글에 다시 물어 넣기, 20개 한도),
 * 고른 파일만 읽기, 형식별 읽기와 자르기, 도구의 목록·찾기·읽기, 계정을 바꾸면 목록 비우기.
 * 구글은 fetch를 바꿔 끼워 흉내 낸다.
 */
import { AlterConnection, Registration, User } from "../../../models/index.js";
import {
  addGoogleDriveFiles,
  getGoogleDriveStatus,
  openGoogleDrivePicker,
  readGoogleDriveFile,
  removeGoogleDriveFile,
  startGoogleDriveConnect,
} from "../../../services/alterGoogleDrive.js";
import { disconnectGoogle, finishGoogleConnect } from "../../../services/alterGoogleOAuth.js";
import { SCHEDULE_STUDENT_DATA_TOOLS } from "../../../services/alterScheduleRun.js";
import { startGoogleCalendarConnect } from "../../../services/alterGoogleCalendar.js";
import { googleCallback } from "../../../routes/alterConnectionHandlers.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { STUDENT_DATA_TOOLS, getTool, runTool } from "../registry.js";
import { matchDriveFiles, PICK_ONE_HINT } from "../defs/getGoogleDrive.tool.js";

const config = { clientId: "cid", clientSecret: "csecret", redirectUri: "https://example.test/cb" };
const picker = { apiKey: "browser-key", appId: "123456789" };
const on = { config, picker, findAcademy: async () => ({ alterGoogleDriveEnabled: true }) };
const calendarOnly = { config, picker, findAcademy: async () => ({ alterGoogleCalendarEnabled: true }) };

const DRIVE = "https://www.googleapis.com/auth/drive.file";
const idToken = (email, sub) => `x.${Buffer.from(JSON.stringify({ email, sub })).toString("base64url")}.y`;
const stateOf = (url) => new URL(url).searchParams.get("state");

/** 주소에 맞춰 답하는 가짜 fetch. routes: [[정규식, 응답]] */
const routeFetch = (routes) => {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const hit = routes.find(([re]) => re.test(String(url)));
    const reply = hit ? hit[1] : { status: 500, body: {} };
    const body = typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body ?? {});
    return {
      ok: reply.status < 400,
      status: reply.status,
      json: async () => JSON.parse(body),
      text: async () => body,
    };
  };
  fn.calls = calls;
  return fn;
};

const ID_A = "fileAAAAAAAAAAAA";
const ID_B = "fileBBBBBBBBBBBB";
const ID_C = "fileCCCCCCCCCCCC";

let user;
let student;
let savedKey;

const connect = async (target, { sub = "sub-1", scope = `openid email ${DRIVE}` } = {}) => {
  const { url, browserNonce } = await startGoogleDriveConnect({ academyId: EVAL_ACADEMY, user: target }, on);
  const fetch = routeFetch([
    [
      /oauth2\.googleapis\.com\/token/,
      {
        status: 200,
        body: { access_token: `acc-${sub}`, refresh_token: `ref-${sub}`, expires_in: 3600, scope, id_token: idToken("t@example.test", sub) },
      },
    ],
    [/revoke/, { status: 200, body: {} }],
  ]);
  return finishGoogleConnect({ state: stateOf(url), code: "c", browserNonce }, { ...on, fetch });
};

const metaRoutes = [
  [new RegExp(`/files/${ID_A}\\?`), { status: 200, body: { id: ID_A, name: "2학기 수업 계획", mimeType: "application/vnd.google-apps.document" } }],
  [new RegExp(`/files/${ID_B}\\?`), { status: 200, body: { id: ID_B, name: "사진.png", mimeType: "image/png" } }],
  [new RegExp(`/files/${ID_C}\\?`), { status: 404, body: {} }],
];

beforeAll(async () => {
  savedKey = process.env.ENCKEY_S;
  process.env.ENCKEY_S = Buffer.alloc(32, 9).toString("base64");
  await startEvalMongo();
  user = (await User(EVAL_ACADEMY).create({ userId: "gdTeach", userName: "드라이브교사", auth: "member" })).toObject();
  await Registration(EVAL_ACADEMY).collection.insertOne({ user: user._id, role: "teacher" });
  student = (await User(EVAL_ACADEMY).create({ userId: "gdStudent", userName: "드라이브학생", auth: "member" })).toObject();
  await Registration(EVAL_ACADEMY).collection.insertOne({ user: student._id, role: "student" });
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
  if (savedKey === undefined) delete process.env.ENCKEY_S;
  else process.env.ENCKEY_S = savedKey;
});

beforeEach(async () => {
  await AlterConnection(EVAL_ACADEMY).deleteMany({});
});

describe("구글 드라이브 연결", () => {
  it("드라이브 연결은 drive.file 범위만 묻고, 캘린더 스위치만 켠 학원에서는 시작하지 않는다", async () => {
    const { url } = await startGoogleDriveConnect({ academyId: EVAL_ACADEMY, user }, on);
    const scope = new URL(url).searchParams.get("scope");
    expect(scope).toBe(`openid email ${DRIVE}`);
    expect(new URL(url).searchParams.get("include_granted_scopes")).toBe("false");
    await expect(startGoogleDriveConnect({ academyId: EVAL_ACADEMY, user }, calendarOnly)).rejects.toMatchObject({
      code: "GOOGLE_DRIVE_DISABLED",
    });
  });

  it("콜백은 state로 찾은 서비스의 범위를 본다", async () => {
    expect(await connect(user)).toEqual({ ok: true, provider: "google_drive" });
    const status = await getGoogleDriveStatus({ academyId: EVAL_ACADEMY, user }, on);
    expect(status).toMatchObject({ connected: true, provider: "google_drive", files: [], fileLimit: 20 });
    expect(status.doc).toBeUndefined();
    // 캘린더 범위만 받은 토큰으로는 드라이브를 연결하지 않는다.
    await AlterConnection(EVAL_ACADEMY).deleteMany({});
    expect(await connect(user, { scope: "openid email https://www.googleapis.com/auth/calendar.events" })).toEqual({
      ok: false,
      reason: "scope",
      provider: "google_drive",
    });
  });

  it("캘린더와 드라이브는 연결이 따로다", async () => {
    await connect(user);
    const both = { ...on, findAcademy: async () => ({ alterGoogleDriveEnabled: true, alterGoogleCalendarEnabled: true }) };
    await startGoogleCalendarConnect({ academyId: EVAL_ACADEMY, user }, both);
    const docs = await AlterConnection(EVAL_ACADEMY).find({ user: user._id }).lean();
    expect(docs.map((d) => `${d.provider}:${d.status}`).sort()).toEqual(["google_calendar:pending", "google_drive:active"]);
  });

  it("파일 고르기 창은 서버 설정이 있어야 열고, 사용자 본인 토큰을 준다", async () => {
    await connect(user);
    const out = await openGoogleDrivePicker({ academyId: EVAL_ACADEMY, user }, on);
    expect(out).toMatchObject({ accessToken: "acc-sub-1", apiKey: "browser-key", appId: "123456789" });
    await expect(openGoogleDrivePicker({ academyId: EVAL_ACADEMY, user }, { ...on, picker: null })).rejects.toMatchObject({
      code: "GOOGLE_NOT_CONFIGURED",
    });
  });
});

describe("고른 파일 목록", () => {
  it("구글에 다시 물어 열리는 파일만 넣고, 이름은 구글이 준 것을 쓴다", async () => {
    await connect(user);
    const fetch = routeFetch(metaRoutes);
    const out = await addGoogleDriveFiles({ academyId: EVAL_ACADEMY, user, fileIds: [ID_A, ID_B, ID_C, ID_A] }, { ...on, fetch });
    expect(out.added).toBe(2);
    expect(out.skipped).toBe(1);
    expect(out.files.map((f) => [f.name, f.readable])).toEqual([
      ["2학기 수업 계획", true],
      ["사진.png", false],
    ]);
    expect(fetch.calls.every((c) => c.init.headers.Authorization === "Bearer acc-sub-1")).toBe(true);
    // 이미 있는 파일은 다시 묻지 않는다.
    const again = await addGoogleDriveFiles({ academyId: EVAL_ACADEMY, user, fileIds: [ID_A] }, { ...on, fetch: routeFetch([]) });
    expect(again.added).toBe(0);
    const removed = await removeGoogleDriveFile({ academyId: EVAL_ACADEMY, user, fileId: ID_B });
    expect(removed.files.map((f) => f.fileId)).toEqual([ID_A]);
  });

  it("잘못된 id와 20개를 넘는 목록은 받지 않는다", async () => {
    await connect(user);
    await expect(
      addGoogleDriveFiles({ academyId: EVAL_ACADEMY, user, fileIds: ["../etc"] }, { ...on, fetch: routeFetch([]) })
    ).rejects.toMatchObject({ code: "GOOGLE_DRIVE_BAD_FILES" });
    const many = Array.from({ length: 20 }, (_, i) => ({ fileId: `fileXXXXXXXXXX${String(i).padStart(2, "0")}`, name: `f${i}` }));
    await AlterConnection(EVAL_ACADEMY).updateOne({ user: user._id, provider: "google_drive" }, { $set: { files: many } });
    await expect(
      addGoogleDriveFiles({ academyId: EVAL_ACADEMY, user, fileIds: [ID_A] }, { ...on, fetch: routeFetch(metaRoutes) })
    ).rejects.toMatchObject({ code: "GOOGLE_DRIVE_LIMIT" });
  });

  it("다른 구글 계정으로 다시 연결하면 예전 계정에서 고른 파일을 비운다", async () => {
    await connect(user, { sub: "sub-1" });
    await addGoogleDriveFiles({ academyId: EVAL_ACADEMY, user, fileIds: [ID_A] }, { ...on, fetch: routeFetch(metaRoutes) });
    await connect(user, { sub: "sub-1" });
    expect((await getGoogleDriveStatus({ academyId: EVAL_ACADEMY, user }, on)).files).toHaveLength(1);
    await connect(user, { sub: "sub-2" });
    expect((await getGoogleDriveStatus({ academyId: EVAL_ACADEMY, user }, on)).files).toHaveLength(0);
  });
});

describe("고른 파일 읽기", () => {
  const seed = async () => {
    await connect(user);
    await addGoogleDriveFiles({ academyId: EVAL_ACADEMY, user, fileIds: [ID_A, ID_B] }, { ...on, fetch: routeFetch(metaRoutes) });
  };

  it("구글 문서는 글자로 내보내 읽고, 길면 자른다", async () => {
    await seed();
    const fetch = routeFetch([
      [new RegExp(`/files/${ID_A}/export\\?mimeType=text%2Fplain`), { status: 200, body: "가".repeat(50) }],
      ...metaRoutes,
    ]);
    const out = await readGoogleDriveFile({ academyId: EVAL_ACADEMY, user, fileId: ID_A, maxChars: 10 }, { ...on, fetch });
    expect(out).toMatchObject({ name: "2학기 수업 계획", text: "가".repeat(10), truncated: true });
  });

  it("목록에 없는 파일과 읽지 못하는 형식은 읽지 않는다", async () => {
    await seed();
    const fetch = routeFetch(metaRoutes);
    await expect(readGoogleDriveFile({ academyId: EVAL_ACADEMY, user, fileId: ID_C }, { ...on, fetch })).rejects.toMatchObject({
      code: "GOOGLE_DRIVE_NOT_SELECTED",
    });
    await expect(readGoogleDriveFile({ academyId: EVAL_ACADEMY, user, fileId: ID_B }, { ...on, fetch })).rejects.toMatchObject({
      code: "GOOGLE_DRIVE_UNSUPPORTED",
    });
    expect(fetch.calls.some((c) => c.url.includes(ID_C))).toBe(false);
  });

  it("학원 스위치가 꺼지면 읽지 않는다", async () => {
    await seed();
    await expect(
      readGoogleDriveFile({ academyId: EVAL_ACADEMY, user, fileId: ID_A }, { ...calendarOnly, fetch: routeFetch(metaRoutes) })
    ).rejects.toMatchObject({ code: "GOOGLE_DRIVE_DISABLED" });
  });
});

describe("get_google_drive_file 도구", () => {
  const files = [
    { fileId: ID_A, name: "2학기 수업 계획", mimeType: "application/vnd.google-apps.document", readable: true },
    { fileId: ID_B, name: "1학기 수업 계획", mimeType: "text/plain", readable: true },
  ];
  const ctxOf = (extra = {}) => ({
    academyId: EVAL_ACADEMY,
    user: { ...user, auth: "owner" },
    listDriveFiles: async () => files,
    readDriveFile: async ({ fileId }) => ({ fileId, name: "2학기 수업 계획", mimeType: "x", text: "본문", truncated: false }),
    turnFacts: { studentData: false },
    ...extra,
  });

  it("학원 스위치가 켜진 대화에만 나오고, 이벤트 예약에는 없다", () => {
    const tool = getTool("get_google_drive_file");
    expect(tool.include({ mode: "chat", alterGoogleDriveEnabled: true })).toBe(true);
    expect(tool.include({ mode: "chat" })).toBe(false);
    expect(tool.include({ mode: "event", alterGoogleDriveEnabled: true })).toBe(false);
    expect(tool.untrustedOutput).toBe(true);
    expect(tool.readOnly).toBe(true);
  });

  it("이름으로 찾되 여러 개면 묻고, 하나면 읽는다", async () => {
    expect(matchDriveFiles(files, "수업 계획")).toHaveLength(2);
    expect(matchDriveFiles(files, "2학기 수업 계획")).toHaveLength(1);
    expect(matchDriveFiles(files, ID_B)[0].name).toBe("1학기 수업 계획");
    const tool = getTool("get_google_drive_file");
    const listed = await tool.handler(ctxOf(), {});
    expect(listed.files).toHaveLength(2);
    expect(listed.summary).toContain(PICK_ONE_HINT);
    const ambiguous = await tool.handler(ctxOf(), { file: "수업 계획" });
    expect(ambiguous.ambiguous).toBe(true);
    // 후보 이름을 결과 글에 적어, 모델이 하나를 몰래 고르지 않고 물을 수 있게 한다.
    expect(ambiguous.summary).toContain("「수업 계획」과 맞는 파일이 2개입니다");
    expect(ambiguous.summary).toContain("「1학기 수업 계획」");
    expect(ambiguous.summary).toContain("「2학기 수업 계획」");
    const read = await tool.handler(ctxOf(), { file: "2학기" });
    expect(read).toMatchObject({ text: "본문", file: { fileId: ID_A } });
    expect(read.auditQuery).toContain("드라이브 파일");
  });

  it("고른 파일이 없거나 연결이 없으면 설정 안내를 돌려준다", async () => {
    const tool = getTool("get_google_drive_file");
    const empty = await tool.handler(ctxOf({ listDriveFiles: async () => [] }), {});
    expect(empty.error).toContain("구글 연결");
    const none = await tool.handler(
      ctxOf({
        listDriveFiles: async () => {
          const err = new Error("구글 드라이브가 연결되어 있지 않습니다.");
          err.code = "GOOGLE_NOT_CONNECTED";
          throw err;
        },
      }),
      { file: "x" }
    );
    expect(none.error).toContain("연결되어 있지 않습니다");
    // 파일 하나를 읽다 실패하면 어느 파일인지 함께 알린다.
    const failedRead = await tool.handler(
      ctxOf({
        readDriveFile: async () => {
          const err = new Error("구글 드라이브가 연결되어 있지 않습니다.");
          err.code = "GOOGLE_NOT_CONNECTED";
          throw err;
        },
      }),
      { file: "2학기" }
    );
    expect(failedRead.error).toBe("「2학기 수업 계획」을 읽지 못했습니다. 구글 드라이브가 연결되어 있지 않습니다.");
  });

  it("파일을 읽은 턴은 학생 정보를 읽은 턴으로 본다(외부 도구로 내보내지 않게)", async () => {
    const ctx = ctxOf();
    await runTool(getTool("get_google_drive_file"), ctx, { file: "2학기" });
    expect(ctx.turnFacts.studentData).toBe(true);
  });
});

describe("리뷰 반영", () => {
  it("학생은 연결·고르기 창·파일 더하기를 할 수 없다", async () => {
    await expect(startGoogleDriveConnect({ academyId: EVAL_ACADEMY, user: student }, on)).rejects.toMatchObject({
      code: "GOOGLE_STAFF_ONLY",
    });
    await expect(startGoogleCalendarConnect({ academyId: EVAL_ACADEMY, user: student }, { ...on, findAcademy: async () => ({ alterGoogleCalendarEnabled: true }) })).rejects.toMatchObject({
      code: "GOOGLE_STAFF_ONLY",
    });
    await expect(openGoogleDrivePicker({ academyId: EVAL_ACADEMY, user: student }, on)).rejects.toMatchObject({
      code: "GOOGLE_STAFF_ONLY",
    });
  });

  it("같은 구글 계정을 캘린더가 쓰고 있으면 드라이브를 끊어도 구글 권한은 거두지 않는다", async () => {
    await connect(user, { sub: "sub-1" });
    await AlterConnection(EVAL_ACADEMY).create({ user: user._id, provider: "google_calendar", status: "active", googleSub: "sub-1" });
    const fetch = routeFetch([[/revoke/, { status: 200, body: {} }]]);
    await disconnectGoogle({ academyId: EVAL_ACADEMY, user, provider: "google_drive" }, { ...on, fetch });
    expect(fetch.calls).toHaveLength(0);
    expect(await AlterConnection(EVAL_ACADEMY).countDocuments({ user: user._id, provider: "google_drive" })).toBe(0);
    // 다른 서비스가 없으면 거둔다.
    const lone = routeFetch([[/revoke/, { status: 200, body: {} }]]);
    await disconnectGoogle({ academyId: EVAL_ACADEMY, user, provider: "google_calendar" }, { ...on, fetch: lone });
    expect(lone.calls).toHaveLength(0); // 캘린더 연결에는 토큰이 없다
    await connect(user, { sub: "sub-1" });
    const again = routeFetch([[/revoke/, { status: 200, body: {} }]]);
    await disconnectGoogle({ academyId: EVAL_ACADEMY, user, provider: "google_drive" }, { ...on, fetch: again });
    expect(again.calls.map((c) => c.url)).toEqual(["https://oauth2.googleapis.com/revoke"]);
  });

  it("서비스마다 쿠키가 따로이고, 콜백은 쓴 서비스의 쿠키만 지운다", async () => {
    const a = await startGoogleDriveConnect({ academyId: EVAL_ACADEMY, user }, on);
    expect(a.cookieName).toBe("alter_gdrive");
    const res = { cleared: [] };
    res.set = () => res;
    res.clearCookie = (name) => (res.cleared.push(name), res);
    res.redirect = (status, url) => ((res.url = url), res);
    await googleCallback({ query: { state: stateOf(a.url), error: "access_denied" }, cookies: { alter_gdrive: a.browserNonce, alter_gcal: "x" } }, res);
    expect(res.cleared).toEqual(["alter_gdrive"]);
    expect(res.url).toMatch(/google=denied&service=drive$/);
  });

  it("동시에 더해도 같은 파일이 두 번 들어가지 않는다", async () => {
    await connect(user);
    const fetch = routeFetch(metaRoutes);
    const results = await Promise.allSettled([
      addGoogleDriveFiles({ academyId: EVAL_ACADEMY, user, fileIds: [ID_A] }, { ...on, fetch }),
      addGoogleDriveFiles({ academyId: EVAL_ACADEMY, user, fileIds: [ID_A] }, { ...on, fetch }),
    ]);
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);
    const doc = await AlterConnection(EVAL_ACADEMY).findOne({ user: user._id, provider: "google_drive" }).lean();
    expect(doc.files.filter((f) => f.fileId === ID_A)).toHaveLength(1);
  });

  it("너무 큰 파일은 다시 고르라 하지 않고 크다고 알린다", async () => {
    await connect(user);
    await addGoogleDriveFiles({ academyId: EVAL_ACADEMY, user, fileIds: [ID_A] }, { ...on, fetch: routeFetch(metaRoutes) });
    const fetch = routeFetch([
      [/export/, { status: 403, body: { error: { errors: [{ reason: "exportSizeLimitExceeded" }] } } }],
      ...metaRoutes,
    ]);
    await expect(readGoogleDriveFile({ academyId: EVAL_ACADEMY, user, fileId: ID_A }, { ...on, fetch })).rejects.toMatchObject({
      code: "GOOGLE_DRIVE_TOO_LARGE",
    });
  });

  it("1MB에서 자를 때 글자 중간을 깨뜨리지 않는다", async () => {
    await connect(user);
    const ID_T = "fileTTTTTTTTTTTT";
    const textMeta = [new RegExp(`/files/${ID_T}\\?fields`), { status: 200, body: { id: ID_T, name: "메모.txt", mimeType: "text/plain" } }];
    await addGoogleDriveFiles({ academyId: EVAL_ACADEMY, user, fileIds: [ID_T] }, { ...on, fetch: routeFetch([textMeta]) });
    const fetch = routeFetch([[/alt=media/, { status: 200, body: "a" + "가".repeat(400000) }], textMeta]);
    const out = await readGoogleDriveFile({ academyId: EVAL_ACADEMY, user, fileId: ID_T, maxChars: 2000000 }, { ...on, fetch });
    expect(out.truncated).toBe(true);
    expect(out.text.endsWith("가")).toBe(true);
    expect(out.text.includes("\uFFFD")).toBe(false);
  });

  it("예약 실행이 알림을 가리는 도구 목록은 레지스트리와 같다", () => {
    expect([...SCHEDULE_STUDENT_DATA_TOOLS].sort()).toEqual([...STUDENT_DATA_TOOLS].sort());
  });
});

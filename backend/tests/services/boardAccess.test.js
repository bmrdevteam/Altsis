/**
 * 보드를 누가 읽고 쓰는지(services/boardAccess.js)와, 글·댓글 화면이 그 판정을 거치는지 지킨다.
 * 2026-12-17 점검: 학기 보드 확인이 보드 보기에만 있어, 학생 그룹을 연 지난 학기 보드의 글·댓글을 지금 학생이 읽었다.
 * 댓글은 보드 구성원인지만 보고 글 열람 권한(canUserSeePost)을 보지 않았다.
 */
import fs from "fs";
import path from "path";
import { fakeModels } from "../helpers/fakeModels.js";
import { callsWithoutImport } from "../helpers/importGuard.js";
import { boardAccess, boardAccessJudge } from "../../src/services/boardAccess.js";
import { loadReadablePost, readablePostIds } from "../../src/services/livePostBoard.js";
import { canRespondForm, isFormMember } from "../../src/services/altForms.js";
import { boardActivityPairs } from "../../src/alter/tools/lib/activityPairs.js";

jest.mock("../../src/models/index.js", () =>
  require("../helpers/fakeModels.js").mockModelsModule(["Registration", "Post", "Board", "AltForm"])
);

const ACADEMY = "academy1";
const NOW_SEASON = "0000000000000000000000a1";
const PAST_SEASON = "0000000000000000000000a0";
const student = { _id: "u-student", userId: "student", auth: "member", schools: [{ school: "school1", schoolId: "S1", schoolAuth: "member" }] };
const manager = { _id: "u-manager", userId: "manager", auth: "member", schools: [{ school: "school1", schoolId: "S1", schoolAuth: "manager" }] };
const students = { groups: { manager: false, teacher: false, student: true }, users: [] };

const board = (id, extra = {}) => ({ _id: id, school: "school1", schoolId: "S1", isActive: true, members: students, ...extra });
const BOARDS = {
  school: board("b-school"),
  now: board("b-now", { scope: "season", season: NOW_SEASON }),
  past: board("b-past", { scope: "season", season: PAST_SEASON }),
};

const id = (n) => `00000000000000000000000${n}`;

beforeEach(() => {
  fakeModels.reset();
  // 학생은 이번 학기에만 학생으로 등록되어 있다(지난 학기 등록 없음).
  fakeModels.put("Registration", {
    _id: "r1",
    user: student._id,
    schoolId: "S1",
    season: NOW_SEASON,
    role: "student",
    isActivated: true,
    period: { start: "2026-09-01", end: "2027-02-28" },
  });
  fakeModels.put("Board", ...Object.values(BOARDS));
  fakeModels.put(
    "Post",
    { _id: id(1), board: "b-school", isActive: true, author: "u-teacher" },
    { _id: id(2), board: "b-past", isActive: true, author: "u-teacher" },
    { _id: id(3), board: "b-school", isActive: true, author: "u-teacher", permissionRead: { users: [{ userId: "someone" }] } },
    { _id: id(4), board: "b-school", isActive: true, author: "u-teacher", isDraft: true }
  );
});

describe("boardAccess", () => {
  test("이번 학기 학생은 학교 보드·이번 학기 보드를 읽고, 지난 학기 보드는 학생 그룹을 열었어도 못 읽는다", async () => {
    expect(await boardAccess(ACADEMY, BOARDS.school, student)).toMatchObject({ canRead: true, role: "student" });
    expect(await boardAccess(ACADEMY, BOARDS.now, student)).toMatchObject({ canRead: true, role: "student" });
    expect(await boardAccess(ACADEMY, BOARDS.past, student)).toEqual({ allowed: false, role: null, canRead: false, canWrite: false });
  });

  test("학교 관리자는 등록 없이도 지난 학기 보드를 연다(운영 예외)", async () => {
    expect((await boardAccess(ACADEMY, BOARDS.past, manager)).canRead).toBe(true);
  });

  test("여러 보드 판정은 한 사람에게 같은 답을 준다", async () => {
    const judge = boardAccessJudge(ACADEMY, student);
    const many = await Promise.all(Object.values(BOARDS).map((one) => judge(one)));
    const single = await Promise.all(Object.values(BOARDS).map((one) => boardAccess(ACADEMY, one, student)));
    expect(many).toEqual(single);
  });
});

describe("loadReadablePost·readablePostIds", () => {
  test("볼 수 있는 글만 돌려주고, 지난 학기 보드 글·고른 사람만 보는 글·남의 초안은 403", async () => {
    expect((await loadReadablePost(ACADEMY, id(1), student)).post?._id).toBe(id(1));
    for (const n of [2, 3, 4]) {
      expect([n, (await loadReadablePost(ACADEMY, id(n), student)).error?.status]).toEqual([n, 403]);
    }
    expect((await loadReadablePost(ACADEMY, id(9), student)).error?.status).toBe(404);
  });

  test("댓글 수는 볼 수 있는 글만 센다", async () => {
    expect([...(await readablePostIds(ACADEMY, [id(1), id(2), id(3), id(4), "bad"], student))]).toEqual([id(1)]);
  });
});

describe("양식도 같은 보드 판정을 쓴다(2026-12-18)", () => {
  const form = (id, boardId, extra = {}) => ({ _id: id, board: boardId, school: "school1", isActive: true, title: id, ...extra });
  const FORMS = {
    school: form("f-school", "b-school"),
    now: form("f-now", "b-now"),
    past: form("f-past", "b-past"),
  };
  beforeEach(() => fakeModels.put("AltForm", ...Object.values(FORMS)));

  test("지난 학기에 등록이 없으면 학생 그룹을 연 지난 학기 보드 양식의 구성원도, 응답할 사람도 아니다", async () => {
    const viewer = await boardAccess(ACADEMY, BOARDS.past, student);
    expect(isFormMember(FORMS.past, BOARDS.past, student, viewer)).toBe(false);
    expect(canRespondForm(FORMS.past, BOARDS.past, student, new Date(), viewer).allowed).toBe(false);
    // 지금 학기 역할만 넘기던 때는 구성원이었다(고친 틈).
    expect(isFormMember(FORMS.past, BOARDS.past, student, "student")).toBe(true);
  });

  test("이번 학기 보드와 학교 보드 양식은 그대로 응답한다", async () => {
    for (const key of ["now", "school"]) {
      const viewer = await boardAccess(ACADEMY, BOARDS[key], student);
      expect([key, canRespondForm(FORMS[key], BOARDS[key], student, new Date(), viewer).allowed]).toEqual([key, true]);
    }
  });

  test("학교 관리자는 등록 없이도 지난 학기 보드 양식을 연다(운영 예외)", async () => {
    const viewer = await boardAccess(ACADEMY, BOARDS.past, manager);
    expect(isFormMember(FORMS.past, BOARDS.past, manager, viewer)).toBe(true);
  });

  test("Alter 활동 목록(read_activity)도 지난 학기 보드 활동을 빼고 같은 답을 준다", async () => {
    const { visible } = await boardActivityPairs({ academyId: ACADEMY, user: student, schoolId: "school1" });
    expect(visible.map((pair) => pair.form._id).sort()).toEqual(["f-now", "f-school"]);
  });
});

describe("보드 접근을 손으로 판정하지 않는다", () => {
  const src = path.join(__dirname, "../../src");
  const read = (file) => fs.readFileSync(path.join(src, file), "utf8");

  // 지금 학기 역할(getUserRoleInSeason)로 보드 구성원을 판정하면 학기 보드 확인이 빠진다. services/boardAccess.js를 쓴다.
  test.each([
    "controllers/posts.js",
    "controllers/comments.js",
    "controllers/surveyResponses.js",
    "controllers/boardChats.js",
    "controllers/aiChat.js",
    "alter/tools/lib/boardPosts.js",
    "services/surveyFileAccess.js",
    // 양식·응답(2026-12-18): 학기 역할만 보던 화면과 지금 학기 역할을 쓰던 Alter 도구·검색
    "controllers/altForms.js",
    "controllers/altSheetRows.js",
    "controllers/formAiChat.js",
    "controllers/altFormFavorites.js",
    "services/alterEventAccess.js",
    "services/alterSearchCatalog.js",
    "services/sheetRowListAccess.js",
    "alter/tools/lib/respondTarget.js",
  ])("%s: getUserRoleInSeason·isBoardMember·hasBoardPermission을 직접 부르지 않는다", (file) => {
    const text = read(file);
    expect(text.match(/\b(getUserRoleInSeason|isBoardMember|hasBoardPermission)\(/g) || []).toEqual([]);
  });

  test("Alter 도구는 지금 학기 역할(ctx.registration.role)을 양식 판정의 역할로 넘기지 않는다", () => {
    const dir = path.join(src, "alter/tools");
    const files = [];
    const walk = (d) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        if (entry.name === "__tests__") continue;
        const full = path.join(d, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".js")) files.push(full);
      }
    };
    walk(dir);
    const hits = files.filter((file) => /schoolRole:\s*ctx\.registration/.test(fs.readFileSync(file, "utf8")));
    expect(hits.map((file) => path.relative(src, file))).toEqual([]);
  });

  test("boardAccess·loadReadablePost를 부르는 파일은 모두 그 이름을 가져온다", () => {
    expect(callsWithoutImport(src, "boardAccess.js", ["boardAccess", "boardAccessJudge"])).toEqual([]);
    expect(callsWithoutImport(src, "livePostBoard.js", ["loadReadablePost", "readablePostIds"])).toEqual([]);
  });
});

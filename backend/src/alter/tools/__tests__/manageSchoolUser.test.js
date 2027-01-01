/**
 * 학교 관리자 지정·해제(#1159 P0-3): 아카데미 관리자만, 정확히 같은 이름·아이디만, 화면과 같은 컨트롤러(users.updateSchool)로.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import tool from "../defs/manageSchoolUser.tool.js";
import { canChangeSchoolLevel } from "../../policy/schoolUserAccess.js";

const S1 = "s1";
const admin = { _id: "a0", academyId: "acad", auth: "admin", schools: [] };
const owner = { _id: "o0", academyId: "acad", auth: "owner", schools: [] };
const manager = { _id: "m1", academyId: "acad", auth: "member", schools: [{ school: S1, schoolAuth: "manager" }] };

const row = (school, schoolAuth) => ({ school, schoolId: school, schoolName: "햇살중", ...(schoolAuth ? { schoolAuth } : {}) });
const USERS = [
  { _id: "u1", userId: "kim", userName: "김교사", auth: "member", schools: [row(S1, "member")] },
  { _id: "u2", userId: "lee", userName: "이관리", auth: "member", schools: [row(S1, "manager")] },
  { _id: "u3", userId: "hong20", userName: "홍길동", auth: "member", schools: [row(S1, "member")] },
  { _id: "u4", userId: "hong21", userName: "홍길동", auth: "member", schools: [row(S1, "member")] },
  { _id: "u5", userId: "boss", userName: "박원장", auth: "admin", schools: [row(S1)] },
];

/** updateSchool 대역: 받은 값을 적고, 같은 줄의 등급을 실제로 바꿔 다시 읽기에 보이게 한다. */
const fakeUsers = (users, calls, { fail = [] } = {}) => ({
  updateSchool: async (req, res) => {
    calls.push([req.user?._id, req.params._id, req.body]);
    if (fail.includes(req.params._id)) return res.status(404).send({ message: "USER_NOT_FOUND" });
    const user = users.find((one) => one._id === req.params._id);
    const school = user.schools.find((one) => one.school === req.body.sid);
    school.schoolAuth = req.body.schoolAuth;
    return res.status(200).send({ schools: user.schools });
  },
});

const ctx = (user = admin, { users = USERS, calls = [], fail = [] } = {}) => ({
  user,
  academyId: "acad",
  school: { _id: S1 },
  deps: { loadSchoolUserRows: async () => users, userControllers: fakeUsers(users, calls, { fail }) },
});
const copy = () => USERS.map((user) => ({ ...user, schools: user.schools.map((one) => ({ ...one })) }));

describe("manage_school_user(#1159 P0-3)", () => {
  test("화면 라우트(isAdmin)와 같이 아카데미 관리자만 바꿀 수 있다", () => {
    expect(canChangeSchoolLevel(admin)).toBe(true);
    expect(canChangeSchoolLevel(owner)).toBe(false);
    expect(canChangeSchoolLevel(manager)).toBe(false);
    expect(canChangeSchoolLevel(undefined)).toBe(false);
  });

  test("학교 관리자·소유자는 카드를 만들지 못하고, 저장도 다시 막힌다", async () => {
    for (const user of [manager, owner]) {
      const out = await tool.propose(ctx(user), { level: "manager", people: ["김교사"] });
      expect(out.error).toBe("FORBIDDEN");
      expect(out.summary).toContain("아카데미 관리자만");
    }
    const calls = [];
    await expect(tool.commit(ctx(manager, { calls }), { level: "manager", people: ["김교사"] })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(calls).toEqual([]);
  });

  test("지정 카드는 할 수 있게 되는 일을 적고, 저장은 화면과 같은 몸통으로 보낸 뒤 다시 읽어 확인한다", async () => {
    const users = copy();
    const calls = [];
    const run = ctx(admin, { users, calls });
    const plan = await tool.propose(run, { level: "manager", people: ["김교사"] });
    expectCardSaid(plan, "manage_school_user");
    expect(plan.summary).toBe(
      "1명을 이 학교의 학교 관리자로 지정합니다: 김교사(kim). 이 학교의 학기·등록·양식·보드를 관리하고 학교 사용자 명단을 볼 수 있게 됩니다."
    );
    const done = await tool.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["a0", "u1", { sid: S1, schoolAuth: "manager" }]]);
    expect(done.summary).toBe("1명을 이 학교의 학교 관리자로 지정했습니다: 김교사(kim).");
    expect(done.refresh).toBe("schoolUsers");
    expect(done.links).toEqual([{ kind: "page", title: "학교 관리 「사용자」 탭", path: "/admin/schools/s1#사용자" }]);
    expect(await tool.verify(run, plan.input, done)).toEqual({ ok: true });
    expect(await tool.verify(ctx(admin), plan.input, done)).toEqual({ ok: false, note: "1명의 학교 등급이 저장한 내용과 다릅니다." });
  });

  test("해제 카드는 학기 등록·수업은 그대로라고 적고, 아이디로도 고른다", async () => {
    const users = copy();
    const calls = [];
    const run = ctx(admin, { users, calls });
    const plan = await tool.propose(run, { level: "member", people: ["lee"] });
    // 해제 카드 단추가 「학교 관리자 지정 진행」으로 보였다(#1159 피클 재확인).
    expect(plan.title).toBe("학교 관리자 해제");
    expect(plan.summary).toBe(
      "1명을 이 학교의 구성원으로 바꿉니다(학교 관리자 해제): 이관리(lee). 이 학교 관리 화면(학기·등록·양식·보드 관리)을 더 쓰지 못합니다. 학기 등록과 수업은 그대로입니다."
    );
    await tool.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["a0", "u2", { sid: S1, schoolAuth: "member" }]]);
  });

  test("동명이인은 아이디를 묻고, 없는 이름은 비슷한 사람으로 바꾸지 않는다", async () => {
    const out = await tool.propose(ctx(), { level: "manager", people: ["홍길동", "김교"] });
    expect(out.error).toBe("INVALID_INPUT");
    expect(out.summary).toContain("같은 이름이 여럿입니다: 홍길동(hong20, hong21)");
    expect(out.summary).toContain("이 학교 사용자 중에 이 이름·아이디가 없습니다: 김교");
    const byId = await tool.propose(ctx(), { level: "manager", people: ["hong21"] });
    expect(byId.summary).toContain("홍길동(hong21)");
  });

  test("아카데미 관리자와 이미 같은 등급인 사람은 건너뛰고, 바꿀 사람이 없으면 카드를 만들지 않는다", async () => {
    const mixed = await tool.propose(ctx(), { level: "manager", people: ["김교사", "이관리", "박원장"] });
    expect(mixed.summary).toContain("1명을 이 학교의 학교 관리자로 지정합니다: 김교사(kim).");
    expect(mixed.summary).toContain("아카데미 관리자는 모든 학교를 관리하므로 학교 등급을 바꾸지 않습니다: 박원장(boss).");
    expect(mixed.summary).toContain("이미 학교 관리자라 건너뜁니다: 이관리(lee).");
    const none = await tool.propose(ctx(), { level: "manager", people: ["이관리"] });
    expect(none.read).toBe(true);
    expect(none.summary).toContain("바꿀 사람이 없어 카드를 만들지 않았습니다.");
  });

  test("카드를 만든 뒤 등급이 바뀌었으면 저장하지 않는다", async () => {
    const users = copy();
    const calls = [];
    const run = ctx(admin, { users, calls });
    const plan = await tool.propose(run, { level: "manager", people: ["김교사", "hong20"] });
    users[2].schools[0].schoolAuth = "manager";
    await expect(tool.commit(run, plan.input, { pin: plan.pin })).rejects.toMatchObject({ code: "CHANGED_SINCE_CARD" });
    expect(calls).toEqual([]);
  });

  test("일부만 저장되면 못 한 사람을 함께 말하고, 모두 실패하면 오류로 낸다", async () => {
    const users = copy();
    const calls = [];
    const run = ctx(admin, { users, calls, fail: ["u3"] });
    const plan = await tool.propose(run, { level: "manager", people: ["kim", "hong20"] });
    const done = await tool.commit(run, plan.input, { pin: plan.pin });
    expect(done.summary).toContain("1명을 이 학교의 학교 관리자로 지정했습니다: 김교사(kim).");
    expect(done.summary).toContain("못 한 1명: 홍길동(hong20");
    expect(done.expect.saved).toEqual(["u1"]);
    const allFail = ctx(admin, { users: copy(), fail: ["u3"] });
    await expect(tool.commit(allFail, { level: "manager", people: ["hong20"] })).rejects.toMatchObject({ code: "TOOL_ERROR" });
  });

  test("아카데미 관리자의 채팅 턴에만 실린다", () => {
    expect(tool.include({ schoolLevelWriter: true, mode: "chat" })).toBe(true);
    expect(tool.include({ schoolLevelWriter: true, mode: "schedule" })).toBe(false);
    expect(tool.include({})).toBe(false);
    expect(tool.include({ schoolLevelWriter: false })).toBe(false);
  });

  test("학교 관리자에게는 아카데미 관리자에게 부탁하라는 말을 준다", async () => {
    const denied = "아카데미 관리자에게 부탁해 주세요.";
    expect(tool.disabledHint({ schoolUserReader: true, schoolLevelWriter: false, mode: "chat" })).toContain(denied);
    expect(tool.disabledHint({ schoolUserReader: true, schoolLevelWriter: true, mode: "chat" })).toBe("");
    expect(tool.disabledHint({ schoolUserReader: true, mode: "schedule" })).toBe("");
    expect(tool.disabledHint({ mode: "chat" })).toBe("");
    const plan = await tool.propose(ctx(manager), { level: "manager", people: ["kim"] });
    expect(plan).toMatchObject({ error: "FORBIDDEN", summary: expect.stringContaining(denied) });
  });
});

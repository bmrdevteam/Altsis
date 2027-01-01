/**
 * 학교 사용자 명단 읽기(#1159 P0-2): 이 학교 관리자만, 이름·아이디·등급·학기 역할·학년·반만, 연락처는 없이.
 */
import tool from "../defs/searchSchoolUsers.tool.js";
import { canReadSchoolUsers, schoolLevelOf } from "../../policy/schoolUserAccess.js";
import { schoolUserRows } from "../lib/schoolUsers.js";
import { mustSayLines, partChecks, stated } from "../../core/counts.js";
import { wrongParts } from "../../core/answerFacts.js";

const S1 = "s1";
const NOW = { _id: "n".repeat(24), school: S1, year: "2026학년도", term: "2학기", period: { start: "2026-08-20" } };
const PREV = { _id: "p".repeat(24), school: S1, year: "2026학년도", term: "1학기", period: { start: "2026-03-02" } };

const manager = { _id: "m1", auth: "member", schools: [{ school: S1, schoolAuth: "manager" }] };
const member = { _id: "t9", auth: "member", schools: [{ school: S1, schoolAuth: "member" }] };
const otherManager = { _id: "o1", auth: "member", schools: [{ school: "s2", schoolAuth: "manager" }] };
const academyAdmin = { _id: "a0", auth: "admin", schools: [] };

const member1 = (school, schoolAuth) => ({ school, schoolId: school, schoolName: school === S1 ? "햇살중" : "별무리고", ...(schoolAuth ? { schoolAuth } : {}) });
const USERS = [
  { _id: "u1", userId: "kim", userName: "김교사", auth: "member", email: "kim@example.com", tel: "010-1111-2222", schools: [member1(S1, "member")] },
  { _id: "u2", userId: "lee", userName: "이관리", auth: "member", email: "lee@example.com", schools: [member1(S1, "manager"), member1("s2", "member")] },
  { _id: "u3", userId: "hong20", userName: "홍길동", auth: "member", snsId: { google: "hong@gmail.com" }, schools: [member1(S1, "member")] },
  { _id: "u4", userId: "hong21", userName: "홍길동", auth: "member", schools: [member1(S1, "member")] },
  { _id: "u5", userId: "boss", userName: "박원장", auth: "admin", schools: [member1(S1)] },
  { _id: "u6", userId: "legacy", userName: "최레거시", auth: "manager", schools: [member1(S1)] },
  { _id: "u7", userId: "new", userName: "정신규", auth: "member", schools: [member1(S1, "member")] },
];
const REGS = {
  [NOW._id]: [
    { user: "u1", role: "teacher" },
    { user: "u2", role: "teacher" },
    { user: "u3", role: "student", grade: "2학년", group: "1반", teacherName: "김담임", subTeacherName: "이관리" },
    { user: "u4", role: "student", grade: "1학년", group: "3반" },
  ],
  [PREV._id]: [{ user: "u7", role: "teacher" }],
};

const run = (user, args = {}, extra = {}, userMessage = "") =>
  tool.handler(
    {
      user,
      userMessage,
      academyId: "acad1",
      school: { _id: S1 },
      season: NOW,
      deps: {
        loadSchoolUserRows: async () => USERS,
        loadSeasonRegistrations: async (seasonId) => REGS[seasonId] || [],
        loadSeasons: async () => [NOW, PREV, { ...PREV, _id: "x".repeat(24), school: "s2", term: "3학기" }],
        ...extra,
      },
    },
    args
  );

describe("search_school_users(#1159)", () => {
  test("이 학교 관리자는 등급·학기 역할·학년·반을 받고, 연락처·구글·이메일은 받지 않는다", async () => {
    const out = await run(manager);
    expect(out.error).toBeUndefined();
    expect(out.total).toBe(7);
    expect(out.season).toBe("2026학년도 2학기");
    expect(out.users.slice(0, 3)).toEqual([
      { name: "박원장", id: "boss", level: "아카데미 관리자", role: "미등록" },
      { name: "이관리", id: "lee", level: "학교 관리자", role: "교사" },
      { name: "최레거시", id: "legacy", level: "학교 관리자", role: "미등록" },
    ]);
    expect(out.users.find((row) => row.id === "hong20")).toEqual({ name: "홍길동", id: "hong20", level: "구성원", role: "학생", grade: "2학년", group: "1반", homeroom: "김담임", subHomeroom: "이관리" });
    // 담임이 적히지 않은 학생은 칸을 비우지 않고 뺀다(#1245: 담임을 "정보 없음"으로 답하던 것).
    expect(out.users.find((row) => row.id === "hong21").homeroom).toBeUndefined();
    expect(out.counts).toEqual({ level: { "아카데미 관리자": 1, "학교 관리자": 2, 구성원: 4 }, role: { 교사: 2, 학생: 2, 미등록: 3 } });
    const text = JSON.stringify(out);
    for (const secret of ["example.com", "010-", "gmail", "snsId", "email", "tel"]) expect(text).not.toContain(secret);
    expect(mustSayLines(out.mustSay)[0]).toBe("학교 사용자: 7명(2026학년도 2학기 기준)");
    // 등급별·역할별 수는 꼭 말할 것이 아니라, 말하면 맞아야 할 수다(2026-12-16 6회차: 묻지 않은 등급별 수 때문에 답을 다시 씀).
    expect(partChecks(out.mustSay)).toEqual(expect.arrayContaining([{ label: "학교 관리자", n: 2, unit: "명" }, { label: "미등록", n: 3, unit: "명" }]));
    expect(out.links[0].path).toBe("/admin/schools/s1#사용자");
  });

  test("교사·다른 학교 관리자는 읽지 않고, 아카데미 관리자는 읽는다", async () => {
    for (const user of [member, otherManager, null]) {
      const out = await run(user);
      expect(out.error).toMatch(/학교 관리자만/);
      expect(out.users).toEqual([]);
    }
    const out = await run(academyAdmin);
    expect(out.total).toBe(7);
  });

  test("다른 학교 소속은 아카데미 관리자에게만 적는다", async () => {
    const byManager = await run(manager, { query: "lee" });
    expect(byManager.users[0].otherSchools).toBeUndefined();
    const byAdmin = await run(academyAdmin, { query: "lee" });
    expect(byAdmin.users[0].otherSchools).toEqual(["별무리고"]);
  });

  test("이름·등급·역할로 거르고, 같은 이름은 아이디로 가리게 알린다", async () => {
    const hong = await run(manager, { query: "홍 길동" });
    expect(hong.users.map((row) => row.id)).toEqual(["hong21", "hong20"]);
    expect(hong.summary).toContain("같은 이름이 여럿: 홍길동(hong21, hong20)");
    expect((await run(manager, { level: "manager" })).users.map((row) => row.id)).toEqual(["lee", "legacy"]);
    expect((await run(manager, { level: "admin" })).users.map((row) => row.id)).toEqual(["boss"]);
    expect((await run(manager, { seasonRole: "none" })).users.map((row) => row.id)).toEqual(["boss", "legacy", "new"]);
    // 거른 수를 학교 전체 인원으로 읽지 않게 둘을 함께 적는다(#1159 피클 재확인).
    const managers = await run(manager, { level: "manager" });
    expect(mustSayLines(managers.mustSay)[0]).toBe("학교 관리자: 2명(2026학년도 2학기 기준)");
    // 학교 전체 수는 요약에만 있고 답에 꼭 넣을 사실(answerFacts)에는 없다(#1460 재검증: 지시문이 답에 옮겨짐).
    expect(mustSayLines(managers.mustSay).join(" ")).not.toContain("7명");
    expect(managers.summary).toContain("학교에 속한 계정 전체(모든 역할)는 7명으로, 학교 관리자 수와 다릅니다");
    // 아카데미 관리자도 이 학교를 관리한다: 지정한 학교 관리자가 있든 없든 함께 적는다.
    expect(managers.summary).toContain("이 학교를 함께 관리하는 아카데미 관리자 1명: 박원장");
    const unset = await run(manager, { level: "manager" }, { loadSchoolUserRows: async () => USERS.filter((row) => !["u2", "u6"].includes(row._id)) });
    expect(unset.summary).toMatch(/^따로 지정한 학교 관리자는 없습니다\(2026학년도 2학기 기준\)\. 이 학교를 함께 관리하는 아카데미 관리자 1명: 박원장/);
    expect(mustSayLines(unset.mustSay).join(" ")).toContain("박원장");
    const none = await run(manager, { query: "없는사람" });
    expect(none.total).toBe(0);
    expect(none.summary).toMatch(/^학교 사용자 7명 중 이름·아이디에 「없는사람」이 들어간 사람은 없습니다\(2026학년도 2학기 기준\)\./);
    expect((await run(manager, { seasonRole: "student", query: "없는사람" })).summary).toBe(
      "2026학년도 2학기 학생 2명 중 이름·아이디에 「없는사람」이 들어간 사람은 없습니다(2026학년도 2학기 기준). 2026학년도 2학기 학생 중 이 이름 조건에 맞지 않는 나머지 2명: 홍길동, 홍길동. 학교에 속한 계정 전체(모든 역할)는 7명으로, 2026학년도 2학기 학생 수와 다릅니다."
    );
  });

  test("「이름에 X가 들어가지 않은」은 exclude로 범위 안에서 빼고, 범위 수·맞는 수·나머지를 함께 적는다(#1460)", async () => {
    const regs = { [NOW._id]: [...REGS[NOW._id], { user: "u5", role: "teacher" }, { user: "u7", role: "teacher" }] };
    const users = [...USERS, { _id: "u8", userId: "t01", userName: "선생님01", auth: "member", schools: [member1(S1, "member")] }];
    regs[NOW._id].push({ user: "u8", role: "teacher" });
    const extra = { loadSchoolUserRows: async () => users, loadSeasonRegistrations: async (seasonId) => regs[seasonId] || [] };
    // 교사 5명: 김교사·이관리·박원장(아카데미 관리자)·정신규·선생님01
    const lacks = await run(manager, { seasonRole: "teacher", exclude: "0" }, extra);
    expect(lacks.users.map((row) => row.name)).toEqual(["박원장", "이관리", "김교사", "정신규"]);
    expect(mustSayLines(lacks.mustSay)[0]).toBe("이름에 「0」이 들어가지 않은 사람: 2026학년도 2학기 교사 5명 중 4명(2026학년도 2학기 기준)");
    // 나머지는 꼭 말할 것이 아니고, 말하면 맞아야 한다(기준선 7회차: 맞는 답도 나머지를 넣으라고 다시 씀).
    expect(mustSayLines(lacks.mustSay).join("\n")).not.toContain("나머지");
    expect(partChecks(lacks.mustSay)).toContainEqual({ label: "나머지", n: 1, unit: "명" });
    expect(wrongParts("교사 2명 중 1명입니다. 나머지 2명은 0이 들어갑니다.", partChecks(lacks.mustSay))).toEqual(["나머지 1명"]);
    expect(mustSayLines(lacks.mustSay).join(" ")).not.toContain("8명");
    expect(lacks.summary).toContain("학교에 속한 계정 전체(모든 역할)는 8명으로");
    // 부정 조건을 긍정 query로 잘못 불러도 범위 수와 나머지 이름이 있어 뒤집어 세지 않는다.
    const has = await run(manager, { seasonRole: "teacher", query: "0" }, extra);
    expect(mustSayLines(has.mustSay)[0]).toMatch(/^이름·아이디에 「0」이 들어간 사람: 2026학년도 2학기 교사 5명 중 1명/);
    expect(partChecks(has.mustSay)).toContainEqual({ label: "나머지", n: 4, unit: "명" });
    // 「교사」에 등급 member를 넣어도 관리자 등급 교사를 뺐다고 적고, 등급 없이 센 수를 함께 준다(#1475 #1483).
    const members = await run(manager, { seasonRole: "teacher", level: "member", exclude: "0" }, extra);
    expect(mustSayLines(members.mustSay)).toContain(
      "등급 조건(구성원)으로 뺀 2명: 박원장, 이관리. 등급을 거르지 않으면 2026학년도 2학기 교사 5명, 그중 이름에 「0」이 들어가지 않은 사람 4명. 등급은 계정 권한이라 교사·학생 역할과 별개입니다"
    );
    // 말에 등급이 없으면 모델이 붙인 등급 조건은 버리고 범위 전체로 센다(#1475 41R: 「교사 4명 중 0명」).
    const unsaid = await run(manager, { seasonRole: "teacher", level: "member", exclude: "0" }, extra, "우리 학교 교사 10명 중에서 이름에 '0'이 들어가지 않은 교사가 몇 명이야?");
    expect(mustSayLines(unsaid.mustSay)[0]).toBe("이름에 「0」이 들어가지 않은 사람: 2026학년도 2학기 교사 5명 중 4명(2026학년도 2학기 기준)");
    expect(unsaid.summary).toContain("말에 등급이 없어 등급 조건(구성원)은 빼고 셌습니다.");
    const said = await run(manager, { seasonRole: "teacher", level: "member", exclude: "0" }, extra, "구성원 등급 교사만");
    expect(mustSayLines(said.mustSay).join(" ")).toContain("등급 조건(구성원)으로 뺀 2명");
    const memberOnly = await run(manager, { level: "member" }, extra);
    expect(mustSayLines(memberOnly.mustSay).join(" ")).toContain("등급을 거르지 않으면 학교 사용자 8명(학기 역할: 교사 5명, 미등록 1명, 학생 2명)");
    expect(mustSayLines((await run(manager, { level: "manager" }, extra)).mustSay).join(" ")).not.toContain("등급 조건");
    // 아이디만 맞는 사람은 exclude로 빠지지 않는다(이름 조건).
    expect((await run(manager, { exclude: "hong" })).total).toBe(7);
  });

  test("다른 학기를 고르면 그 학기 등록으로 역할을 본다", async () => {
    const out = await run(manager, { semester: "지난 학기", seasonRole: "teacher" });
    expect(out.season).toBe("2026학년도 1학기");
    expect(out.users.map((row) => row.id)).toEqual(["new"]);
    // 다른 학교 학기 id는 고르지 않는다.
    const missing = await run(manager, { semester: "x".repeat(24) });
    expect(missing.error).toBeTruthy();
    expect(missing.users).toEqual([]);
  });

  test("많으면 앞에서 자르되 수는 전체로 센다", async () => {
    const out = await run(manager, { limit: 2 });
    expect(out.count).toBe(2);
    expect(out.total).toBe(7);
    expect(out.truncated).toBe(true);
    expect(out.summary).toContain("앞 2명만 users에 있습니다");
  });

  test("명단을 못 읽으면 없다고 하지 않고 못 읽었다고 한다", async () => {
    const out = await run(manager, {}, { loadSchoolUserRows: async () => { throw new Error("db down"); } });
    expect(out.error).toBe("학교 사용자 명단을 불러오지 못했습니다.");
  });
});

describe("등급 판정(policy/schoolUserAccess)", () => {
  test("계정 등급이 먼저, 아니면 그 학교 소속 줄", () => {
    expect(schoolLevelOf({ auth: "owner" }, S1)).toBe("owner");
    expect(schoolLevelOf(academyAdmin, S1)).toBe("admin");
    expect(schoolLevelOf(manager, S1)).toBe("manager");
    expect(schoolLevelOf(manager, "s2")).toBe("member");
    expect(schoolLevelOf({ auth: "manager", schools: [{ school: S1 }] }, S1)).toBe("manager");
    expect(schoolLevelOf({ auth: "manager", schools: [{ school: S1, schoolAuth: "member" }] }, S1)).toBe("member");
    expect(canReadSchoolUsers(manager, "")).toBe(false);
  });

  test("명단 줄에는 고른 값만 남는다", () => {
    const rows = schoolUserRows([{ _id: "u1", userId: "a", userName: "가", auth: "member", password: "x", email: "e@x", schools: [] }], [], { schoolId: S1 });
    expect(rows).toEqual([{ name: "가", id: "a", level: "member", role: "none", grade: "", group: "", homeroom: "", subHomeroom: "" }]);
  });

  test("학부모 등록은 학부모로, 미등록과 섞지 않는다(#2611)", () => {
    const users = [{ _id: "p1", userId: "parent1", userName: "학부모", auth: "member", schools: [] }];
    const rows = schoolUserRows(users, [{ user: "p1", role: "parent" }], { schoolId: S1 });
    expect(rows[0].role).toBe("parent");
    expect(schoolUserRows(users, [{ user: "p1", role: "parent" }], { schoolId: S1, role: "none" })).toEqual([]);
  });

  test("학년을 주면 그 학년 학생만, 학년별·반별 수는 코드가 센다(6회차 ct-grade2-classes)", async () => {
    const second = await run(manager, { grade: "2" });
    expect(second.total).toBe(1);
    expect(second.users.map((row) => row.id)).toEqual(["hong20"]);
    expect(mustSayLines(second.mustSay)[0]).toBe("2026학년도 2학기 2학년 학생: 1명(2026학년도 2학기 기준)");
    const students = await run(manager, { seasonRole: "student" });
    expect(students.summary).toContain("학생 학년별: 1학년 1명, 2학년 1명");
    expect(students.summary).toContain("학생 반별: 1학년 3반 1명, 2학년 1반 1명");
    const parts = partChecks(students.mustSay);
    expect(parts).toEqual(expect.arrayContaining([{ label: "2학년 1반", n: 1, unit: "명" }, { label: "1학년", n: 1, unit: "명" }]));
    // 답이 반별 수를 틀리게 말하면 맞는 수로 돌려보낸다. 말하지 않은 반은 보지 않는다.
    expect(wrongParts("학생은 2명입니다. 2학년 1반: 4명", parts)).toEqual(["2학년 1반 1명"]);
    expect(wrongParts("학생은 2명입니다.", parts)).toEqual([]);
  });
});

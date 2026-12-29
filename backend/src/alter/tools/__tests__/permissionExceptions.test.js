/**
 * 학기 권한 예외(#1159 P1): 사람·학년별로 수업 개설·수강신청·평가를 따로 열고 닫는다.
 * 화면(학교 관리 > 학기 > 권한)과 같은 컨트롤러를 부르고, 「그 사람들만」은 예외를 넣은 뒤 역할 기본값을 닫는다.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import tool from "../defs/managePermissionExceptions.tool.js";

const manager = { _id: "u1", academyId: "acad", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const member = { ...manager, schools: [{ school: "s1", schoolAuth: "member" }] };
const SID = "n".repeat(24);

const REGS = [
  { _id: "r1", user: "p1", userId: "kim1", userName: "김하나", role: "student", grade: "3학년", group: "1" },
  { _id: "r2", user: "p2", userId: "lee1", userName: "이둘", role: "student", grade: "3", group: "2" },
  { _id: "r3", user: "p3", userId: "park1", userName: "박셋", role: "student", grade: "2", group: "1" },
  { _id: "r4", user: "p4", userId: "choi1", userName: "최넷", role: "teacher" },
  { _id: "r5", user: "p5", userId: "kim2", userName: "김하나", role: "student", grade: "1", group: "1" },
];

const makeSeason = (enrollment = { teacher: true, student: true, exceptions: [] }) => ({
  _id: SID,
  school: "s1",
  year: "2026학년도",
  term: "2학기",
  period: { start: "2026-08-20", end: "2027-01-10" },
  permissionEnrollmentV2: enrollment,
  permissionSyllabusV2: { teacher: true, student: false, exceptions: [] },
});

/** 화면 컨트롤러 대역: controllers/seasons.js처럼 예외를 넣고 지우고, 기본값은 예외 아닌 사람에게만. */
const fakeControllers = (season, calls) => ({
  addPermissionException: async (req, res) => {
    calls.push(["add", req.params.type, req.body.registration, req.body.isAllowed]);
    const reg = REGS.find((row) => row._id === req.body.registration);
    const list = season.permissionEnrollmentV2.exceptions;
    const ex = list.find((one) => one.userId === reg.userId);
    if (ex) ex.isAllowed = req.body.isAllowed;
    else list.push({ registration: reg._id, role: reg.role, user: reg.user, userName: reg.userName, userId: reg.userId, isAllowed: req.body.isAllowed });
    return res.status(200).send({});
  },
  removePermissionException: async (req, res) => {
    calls.push(["remove", req.params.type, req.query.registration]);
    const list = season.permissionEnrollmentV2.exceptions;
    const at = list.findIndex((one) => one.registration === req.query.registration);
    if (at < 0) return res.status(404).send({ message: "EXCEPTION_NOT_FOUND" });
    list.splice(at, 1);
    return res.status(200).send({});
  },
  updatePermission: async (req, res) => {
    calls.push(["base", req.params.type, req.body]);
    Object.assign(season.permissionEnrollmentV2, req.body);
    return res.status(200).send({});
  },
});

const ctx = (season, calls = [], user = manager) => ({
  user,
  academyId: "acad",
  season: { _id: SID },
  deps: {
    loadSeasons: async () => [season],
    loadSeasonRegistrations: async () => REGS,
    seasonControllers: fakeControllers(season, calls),
  },
});

describe("manage_permission_exceptions(#1159 P1)", () => {
  test("「3학년만 수강신청」: 3학년 허용 예외를 넣은 뒤 학생 기본값을 닫고, 닫히는 사람 수를 카드에 적는다", async () => {
    const season = makeSeason();
    const calls = [];
    const c = ctx(season, calls);
    const card = await tool.propose(c, { permission: "enrollment", action: "allow", grades: ["3학년"], only: true });
    expectCardSaid(card, "manage_permission_exceptions");
    expect(card.title).toBe("수강신청 권한 예외");
    expect(card.summary).toBe("2026학년도 2학기 수강신청 권한: 2명(김하나, 이둘)을 예외로 허용합니다. 학생 기본값을 닫힘으로 바꿔 대상 밖 2명은 닫힙니다.");
    expect(card.card.fields).toContainEqual({ label: "학생 기본값", value: "열림 → 닫힘(대상 밖 학생 2명이 닫힘)", i18n: { label: { key: "say.label.studentDefault", params: {} }, value: { key: "say.value.defaultCloses", params: { roleSay: "say.word.role.student", n: 2 } } } }); // 이름표의 종류(다른 언어 화면용)
    expect(card.card.fields).toContainEqual(expect.objectContaining({ label: "지금과 달라지는 사람", value: "0명(나머지 2명은 지금 값과 같고 기본값이 바뀌어도 그대로 둠)" }));
    const done = await tool.commit(c, card.input, { pin: card.pin });
    // 예외가 먼저, 기본값이 나중: 그래야 대상이 같이 닫히지 않는다.
    expect(calls).toEqual([
      ["add", "enrollment", "r1", true],
      ["add", "enrollment", "r2", true],
      ["base", "enrollment", { student: false }],
    ]);
    expect(done.summary).toBe("2026학년도 2학기 수강신청 권한: 2명(김하나, 이둘)을 예외로 허용했습니다. 학생 기본값을 닫았습니다.");
    expect(done.refresh).toBe("season");
    expect(await tool.verify(c, card.input, done)).toEqual({ ok: true });
  });

  test("같은 이름이 둘이면 묻고, 아이디로 부르면 그 사람만", async () => {
    const season = makeSeason();
    const out = await tool.propose(ctx(season), { permission: "enrollment", action: "block", people: ["김하나"] });
    expect(out.error).toBe("INVALID_INPUT");
    expect(out.summary).toContain("「김하나」 이름이 여럿입니다: 김하나(kim1, 학생 3학년 1반), 김하나(kim2, 학생 1학년 1반)");
    const card = await tool.propose(ctx(season), { permission: "enrollment", action: "block", people: ["kim2"] });
    expect(card.summary).toContain("1명(김하나)을 예외로 막습니다");
    expect(card.card.fields).toContainEqual(expect.objectContaining({ label: "지금과 달라지는 사람", value: "1명" }));
  });

  test("이미 같은 예외면 카드를 만들지 않고, 없는 사람은 비슷한 이름을 알려 준다", async () => {
    const season = makeSeason({ teacher: true, student: false, exceptions: [{ registration: "r3", role: "student", userId: "park1", userName: "박셋", isAllowed: true }] });
    const same = await tool.propose(ctx(season), { permission: "enrollment", action: "allow", people: ["박셋"] });
    expect(same.read).toBe(true);
    expect(same.summary).toContain("이미 예외로 허용돼 있습니다");
    const missing = await tool.propose(ctx(season), { permission: "enrollment", action: "allow", people: ["박셋님"] });
    expect(missing.summary).toContain("비슷한 이름: 박셋");
  });

  test("예외 지우기는 화면과 같은 삭제 컨트롤러로, 기본값으로 돌아감을 카드에 적는다", async () => {
    const season = makeSeason({ teacher: true, student: false, exceptions: [{ registration: "r3", role: "student", userId: "park1", userName: "박셋", isAllowed: true }] });
    const calls = [];
    const c = ctx(season, calls);
    const card = await tool.propose(c, { permission: "enrollment", action: "remove", people: ["박셋", "이둘"] });
    expect(card.card.fields[0]).toEqual({ label: "대상", value: "1명: 박셋", i18n: { value: { key: "say.value.peopleNamed", params: { n: 1, names: "박셋" } } } });
    expect(card.card.fields).toContainEqual(expect.objectContaining({ label: "건너뜀", value: "1명: 이둘(예외 없음)" }));
    // 「1명(박셋)을 예외를 지웠습니다」처럼 조사가 겹치지 않는다(#1159 37R).
    expect(card.summary).toContain("1명(박셋)의 예외를 지웁니다");
    const done = await tool.commit(c, card.input, { pin: card.pin });
    expect(done.summary).toContain("1명(박셋)의 예외를 지웠습니다");
    expect(calls).toEqual([["remove", "enrollment", "r3"]]);
    expect(season.permissionEnrollmentV2.exceptions).toEqual([]);
  });

  test("all: 「예외 모두 풀어 줘」는 이름을 넣지 않고 지금 예외 목록 전부를 지운다(#1705)", async () => {
    const exceptions = [REGS[0], REGS[2], REGS[4]].map((reg) => ({ registration: reg._id, role: reg.role, user: reg.user, userId: reg.userId, userName: reg.userName, isAllowed: true }));
    const season = makeSeason({ teacher: false, student: false, exceptions });
    const calls = [];
    const c = ctx(season, calls);
    const card = await tool.propose(c, { permission: "enrollment", action: "remove", all: true });
    expect(card.summary).toBe("2026학년도 2학기 수강신청 권한: 3명(김하나, 김하나, 박셋)의 예외를 지웁니다.");
    expect(card.card.fields.map((f) => f.label)).not.toContain("건너뜀");
    await tool.commit(c, card.input, { pin: card.pin });
    expect(calls).toEqual([["remove", "enrollment", "r1"], ["remove", "enrollment", "r5"], ["remove", "enrollment", "r3"]]);
    expect(season.permissionEnrollmentV2.exceptions).toEqual([]);
    const again = await tool.propose(c, { permission: "enrollment", action: "remove", all: true });
    expect(again.read).toBe(true);
    expect(again.summary).toContain("예외로 따로 지정한 사람이 없습니다");
    expect((await tool.propose(c, { permission: "enrollment", action: "allow", all: true })).summary).toContain("remove와 함께만");
    expect((await tool.propose(c, { permission: "enrollment", action: "remove", all: true, people: ["김하나"] })).summary).toContain("people·grades 없이");
  });

  test("list는 기본값과 예외를 읽기만 하고, 관리자가 아니면 거절하고, 카드 뒤 예외가 바뀌면 저장하지 않는다", async () => {
    const season = makeSeason({ teacher: true, student: false, exceptions: [{ registration: "r3", role: "student", userId: "park1", userName: "박셋", isAllowed: true }] });
    const list = await tool.propose(ctx(season), { permission: "enrollment", action: "list" });
    expect(list.summary).toBe("2026학년도 2학기 수강신청 권한 기본값: 교사 열림, 학생 닫힘. 예외 허용 1명: 박셋.");
    const denied = await tool.propose(ctx(season, [], member), { permission: "enrollment", action: "list" });
    expect(denied.summary).toMatch(/학교 관리자만/);
    const calls = [];
    const c = ctx(season, calls);
    const card = await tool.propose(c, { permission: "enrollment", action: "allow", people: ["이둘"] });
    season.permissionEnrollmentV2.exceptions.push({ registration: "r1", role: "student", userId: "kim1", userName: "김하나", isAllowed: false });
    await expect(tool.commit(c, card.input, { pin: card.pin })).rejects.toThrow(/카드를 만든 뒤 학기 권한이나 예외가 바뀌었습니다/);
    expect(calls).toEqual([]);
  });

  test("only는 allow에만, 학년 없는 말은 되묻는다", async () => {
    const season = makeSeason();
    expect((await tool.propose(ctx(season), { permission: "enrollment", action: "block", grades: ["3학년"], only: true })).summary).toMatch(/allow와 함께만/);
    expect((await tool.propose(ctx(season), { permission: "enrollment", action: "allow", grades: ["전체"] })).summary).toMatch(/학년을 읽지 못했습니다/);
  });
});

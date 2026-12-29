import { expectCardSaid } from "./helpers/cardSaid.js";
import manageRegistrations from "../defs/manageRegistrations.tool.js";

// 학기 사용자 등록: 학교에 있는 계정을 정확한 이름으로만 등록하고, 학년·반을 바꿀 때 담임·역할은 그대로 보낸다.
const manager = { _id: "u1", academyId: "acad", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const member = { ...manager, schools: [{ school: "s1", schoolAuth: "member" }] };
const NOW = { _id: "n".repeat(24), school: "s1", year: "2026학년도", term: "2학기", period: { start: "2026-08-20" }, isActivated: true };
const NEXT = { _id: "x".repeat(24), school: "s1", year: "2027학년도", term: "1학기", period: { start: "2027-03-02" }, isActivated: false };
const USERS = [
  { _id: "a".repeat(24), userId: "sky01", userName: "김하늘" },
  { _id: "b".repeat(24), userId: "sea01", userName: "이바다" },
  { _id: "c".repeat(24), userId: "min01", userName: "박민수" },
  { _id: "d".repeat(24), userId: "min02", userName: "박민수" },
];
const REGS = {
  [NOW._id]: [
    { _id: "r1".padEnd(24, "0"), user: "a".repeat(24), userId: "sky01", userName: "김하늘", role: "student", grade: "1", group: "1", teacher: "t".repeat(24), updatedAt: new Date("2026-12-01T00:00:00Z") },
    { _id: "r2".padEnd(24, "0"), user: "e".repeat(24), userId: "teach", userName: "정선생", role: "teacher" },
  ],
  [NEXT._id]: [],
};
const ok = (calls, name) => async (req, res) => (calls.push([name, req.params?._id, req.body]), res.status(200).send({}));

const ctx = (user = manager, extra = {}) => ({
  user,
  academyId: "acad",
  season: { _id: NOW._id },
  ...extra,
  deps: {
    loadSeasons: async () => [NOW, NEXT],
    loadSchoolUsers: async () => USERS,
    loadSeasonRegistrations: async (id) => REGS[String(id)] || [],
    ...(extra.deps || {}),
  },
});

describe("학기 사용자 등록", () => {
  test("등록은 정확히 같은 이름만, 이미 등록된 사람은 건너뛰고 메일은 보내지 않는다고 말한다", async () => {
    const calls = [];
    const run = ctx(manager, { deps: { registrationControllers: { create: ok(calls, "create") } } });
    const plan = await manageRegistrations.propose(run, {
      action: "add",
      people: [{ name: "이바다", grade: "1", group: "2" }, { name: "김하늘" }],
    });
    expect(plan.summary).toBe(
      "2026학년도 2학기에 학생 1명을 등록합니다: 이바다(1학년 2반). 이미 등록된 1명(김하늘)은 건너뜁니다. 활성 학기라 바로 이 학기 화면이 보입니다. 새 계정을 만들거나 메일을 보내지는 않습니다."
    );
    const done = await manageRegistrations.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["create", undefined, { season: NOW._id, user: "b".repeat(24), role: "student", grade: "1", group: "2" }]]);
    expect(done.summary).toBe("2026학년도 2학기에서 1명을 등록했습니다: 이바다.");
  });

  test("동명이인은 아이디를 묻고, 없는 이름은 새 계정을 만들지 않는다고 말한다", async () => {
    const out = await manageRegistrations.propose(ctx(), { action: "add", people: [{ name: "박민수" }, { name: "김하" }] });
    expect(out.summary).toContain("같은 이름이 여럿입니다: 박민수(min01, min02)");
    expect(out.summary).toContain("이 학교에 이 이름·아이디의 계정이 없습니다: 김하");
    expect(out.summary).toContain("먼저 학교 관리자가 계정을 만들어야");
    const byId = await manageRegistrations.propose(ctx(), { action: "add", registerAs: "teacher", people: [{ name: "min02" }] });
    expectCardSaid(byId, "manage_registrations");
    expect(byId.summary).toContain("교사 1명을 등록합니다: 박민수");
  });

  test("학년·반 바꾸기는 담임·역할을 그대로 함께 보낸다", async () => {
    const calls = [];
    const run = ctx(manager, { deps: { registrationControllers: { update: ok(calls, "update") } } });
    const plan = await manageRegistrations.propose(run, { action: "assign", people: [{ name: "김하늘", group: "3" }] });
    expect(plan.summary).toBe("2026학년도 2학기 등록 1명의 학년·반을 바꿉니다: 김하늘 1학년 1반 → 1학년 3반. 역할·담임은 그대로입니다.");
    await manageRegistrations.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["update", "r1".padEnd(24, "0"), { role: "student", grade: "1", group: "3", teacher: "t".repeat(24) }]]);
  });

  test("#1093: 학기 표기가 「1학년」·「1반」이면 숫자만 말해도 단위를 붙여 저장하고, 카드에 단위를 한 번만 적는다", async () => {
    const unitRegs = [
      { ...REGS[NOW._id][0], grade: "1학년", group: "1반" },
      { _id: "r4".padEnd(24, "0"), user: "f".repeat(24), userId: "f1", userName: "최별", role: "student", grade: "2학년", group: "3반" },
    ];
    const calls = [];
    const run = ctx(manager, {
      deps: { loadSeasonRegistrations: async () => unitRegs, registrationControllers: { update: ok(calls, "update"), create: ok(calls, "create") } },
    });
    const plan = await manageRegistrations.propose(run, { action: "assign", people: [{ name: "김하늘", grade: "3", group: "2" }] });
    expect(plan.summary).toContain("김하늘 1학년 1반 → 3학년 2반");
    await manageRegistrations.commit(run, plan.input, { pin: plan.pin });
    expect(calls[0][2]).toMatchObject({ grade: "3학년", group: "2반" });
    // 이미 같은 값을 단위 없이 말해도 같은 것으로 본다.
    const same = await manageRegistrations.propose(run, { action: "assign", people: [{ name: "김하늘", grade: "1", group: "1반" }] });
    expect(same.summary).toContain("지금과 같아");
    // 망가진 값(「3」)을 「원래대로 1학년 1반」으로 되돌리면 화면 표기로 돌아온다.
    const brokenRegs = [{ ...unitRegs[0], grade: "3", group: "2" }, unitRegs[1], { ...unitRegs[1], _id: "r5".padEnd(24, "0"), userName: "한솔", userId: "h1" }];
    const broken = ctx(manager, { deps: { loadSeasonRegistrations: async () => brokenRegs, registrationControllers: { update: ok(calls, "update") } } });
    const back = await manageRegistrations.propose(broken, { action: "assign", people: [{ name: "김하늘", grade: "1", group: "1" }] });
    expect(back.summary).toContain("김하늘 3학년 2반 → 1학년 1반");
    await manageRegistrations.commit(broken, back.input, { pin: back.pin });
    expect(calls[1][2]).toMatchObject({ grade: "1학년", group: "1반" });
    const added = await manageRegistrations.propose(run, { action: "add", people: [{ name: "이바다", grade: "1", group: "2" }] });
    expect(added.summary).toContain("이바다(1학년 2반)");
    await manageRegistrations.commit(run, added.input, { pin: added.pin });
    expect(calls[2][2]).toMatchObject({ grade: "1학년", group: "2반" });
  });

  test("저장 뒤 다시 읽기(#879): 등록·학년반·복사가 학기에 들어갔는지 본다", async () => {
    const run = ctx(manager, { deps: { registrationControllers: { create: ok([], "create"), update: ok([], "update"), copyFromSeason: ok([], "copy") } } });
    const added = await manageRegistrations.commit(run, { action: "add", semester: NOW._id, people: [{ name: "이바다" }] });
    expect(added.expect).toEqual({ season: NOW._id, saved: [{ user: "b".repeat(24) }] });
    expect(await manageRegistrations.verify(run, { action: "add" }, added)).toEqual({ ok: false, note: "학기 등록 1명이 저장한 내용과 다릅니다." });
    const seen = ctx(manager, { deps: { loadSeasonRegistrations: async () => [...REGS[NOW._id], { _id: "r3", user: "b".repeat(24) }] } });
    expect(await manageRegistrations.verify(seen, { action: "add" }, added)).toEqual({ ok: true });

    const moved = await manageRegistrations.commit(run, { action: "assign", semester: NOW._id, people: [{ name: "김하늘", group: "3" }] });
    expect(moved.expect.saved).toEqual([{ id: "r1".padEnd(24, "0"), grade: "1", group: "3" }]);
    expect((await manageRegistrations.verify(run, { action: "assign" }, moved)).ok).toBe(false);

    const copied = await manageRegistrations.commit(run, { action: "copy", semester: NEXT._id, fromSemester: NOW._id });
    expect(copied.expect).toEqual({ season: NEXT._id });
    expect(await manageRegistrations.verify(run, { action: "copy" }, copied)).toEqual({ ok: false, note: "복사한 등록이 학기에 없습니다." });
    expect(await manageRegistrations.verify(run, { action: "copy" }, { expect: { season: NOW._id } })).toEqual({ ok: true });
  });

  test("등록 복사는 빈 학기에만, 관리자가 아니면 카드를 만들지 않는다", async () => {
    const calls = [];
    const run = ctx(manager, { deps: { registrationControllers: { copyFromSeason: ok(calls, "copy") } } });
    const plan = await manageRegistrations.propose(run, { action: "copy", semester: "다음 학기", fromSemester: "지금 학기" });
    expect(plan.summary).toBe("2026학년도 2학기의 등록 2명(교사 1명, 학생 1명)을 학년·반·담임 그대로 2027학년도 1학기에 복사합니다.");
    await manageRegistrations.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["copy", undefined, { fromSeason: NOW._id, toSeason: NEXT._id }]]);
    const full = await manageRegistrations.propose(run, { action: "copy", fromSemester: "다음 학기" });
    expect(full.summary).toMatch(/이미 등록이 2명 있어 통째로 복사하지 않습니다/);
    const denied = await manageRegistrations.propose(ctx(member), { action: "add", people: [{ name: "이바다" }] });
    expect(denied.summary).toMatch(/학교 관리자만/);
  });

  test("카드를 만든 뒤 관리자가 아니게 되면, 누를 때 등록하지 않는다(#865)", async () => {
    const calls = [];
    const controllers = { registrationControllers: { create: ok(calls, "create"), update: ok(calls, "update"), copyFromSeason: ok(calls, "copy") } };
    const plan = await manageRegistrations.propose(ctx(manager, { deps: controllers }), { action: "assign", people: [{ name: "김하늘", group: "3" }] });
    expect(plan.error).toBeUndefined();
    await expect(
      manageRegistrations.commit(ctx(member, { deps: controllers }), { action: "assign", people: [{ name: "김하늘", group: "3" }] }, { pin: plan.pin })
    ).rejects.toThrow(/관리자/);
    expect(calls).toEqual([]);
  });
});

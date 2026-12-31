/** 학기 없이 학교에서 여는 턴(core/place.js): 누가 들어오고, 어떤 도구가 열리고, 카드가 그 학교로만 저장되는지. */
import { resolveAlterContext, resolveMcpAccess } from "../access.js";
import { buildSkillGate, evaluateSkillAccess } from "../skillGate.js";
import { placeFields, placeRef, schoolOfPlace, schoolPlace } from "../../core/place.js";
import { WITHOUT_SEASON_IDS, withoutSeason } from "../../core/withoutSeason.js";
import { listTools } from "../../tools/registry.js";
import { commitWrite } from "../../tools/writeConfirm.js";
import { DISPATCH_SKILLS } from "../../skills/dispatchSkills.js";
import { prepareAlterAgentCall } from "../../../services/alterAgent.js";
import { entryOf } from "../../../services/aiEntry.js";
import { validateAlterTurnBody } from "../../../routes/alterTurnInput.js";

const SCHOOL = "64b0000000000000000000a1";
const OTHER = "64b0000000000000000000b1";
const SEASON = "64b0000000000000000000c1";
const PLACE = schoolPlace(SCHOOL);

const person = (fields = {}) => ({ _id: "u1", userId: "user1", auth: "member", schools: [{ school: SCHOOL, schoolAuth: "member" }], ...fields });
const manager = person({ schools: [{ school: SCHOOL, schoolAuth: "manager" }] });

/** 스위치를 모두 켠 학원. */
const ON = { webSearchEnabled: true, imageGenEnabled: true, boardEnabled: true, plans: { shift: { enabled: true } }, alterGoogleCalendarEnabled: true, alterGoogleDriveEnabled: true, driveEnabled: true, alterStudentModeEnabled: true, alterDmEnabled: true, chatEnabled: true };

const deps = ({ permission = { teacher: true, member: true }, school = {}, registered = false, running = false, academy = {} } = {}) => ({
  findAcademy: async () => ({ aiEnabled: true, aiApiKey: "k", plans: { ctrl: { enabled: true } }, ...academy }),
  findSeason: async () => {
    throw new Error("학기를 찾으면 안 된다");
  },
  findSchool: async (id) => ({ _id: id, aiEnabled: true, aiBySchool: true, aiConfig: { permission }, ...school }),
  findRegistration: async () => {
    throw new Error("등록을 찾으면 안 된다");
  },
  hasRegistration: async () => registered,
  hasActiveSeason: async () => running,
});
const open = (user, options = {}, allowSchool = "member", place = PLACE) =>
  resolveAlterContext("demo", user, place, { runner: "chat", deps: deps(options), skipQuota: true, allowSchool });
const REFUSED = { status: 403, code: "PERMISSION_DENIED" };

describe("곳을 나르는 글자", () => {
  test("학교와 학기를 섞지 않는다", () => {
    expect(schoolOfPlace(PLACE)).toBe(SCHOOL);
    for (const value of [SEASON, "", null, { $ne: null }, `${PLACE}x`, "school-abc", [PLACE]]) expect(schoolOfPlace(value)).toBe("");
    expect(placeFields(PLACE)).toEqual({ seasonId: "", place: PLACE });
    expect(placeFields(SEASON)).toEqual({ seasonId: SEASON });
    expect([placeRef(placeFields(PLACE)), placeRef(placeFields(SEASON)), placeRef({})]).toEqual([PLACE, SEASON, ""]);
  });

  test("턴 입력은 학기 id와 학교 글자만 받는다", () => {
    const check = (season) => validateAlterTurnBody({ season, message: "안녕" }, { isKnownSkill: () => true });
    expect(check(PLACE)).toBeNull();
    expect(check(SEASON)).toBeNull();
    for (const bad of ["school-", "school-../x", { $ne: null }]) expect(check(bad)).toMatchObject({ status: 400 });
  });
});

describe("입구", () => {
  test("학교 관리자는 교사 권한으로, 허용된 구성원은 member로 들어온다", async () => {
    expect(await open(manager)).toMatchObject({ role: "teacher", season: null, registration: null, place: PLACE });
    expect(await open(person())).toMatchObject({ role: "member", season: null });
  });

  test("구성원은 학교가 따로 허용해야 하고, 교사·학생 허용은 구성원 허용이 아니다", async () => {
    await expect(open(person(), { permission: { teacher: true, student: true } })).rejects.toMatchObject(REFUSED);
    const blocked = { member: true, exceptions: [{ user: "u1", isAllowed: false }] };
    await expect(open(person(), { permission: blocked })).rejects.toMatchObject(REFUSED);
    await expect(open(manager, { permission: { teacher: false, member: true } })).rejects.toMatchObject(REFUSED);
  });

  test("등록된 학기가 있는 사람은 학생이든 관리자든 이 길로 들어오지 못한다", async () => {
    for (const user of [person(), manager]) await expect(open(user, { registered: true })).rejects.toMatchObject(REFUSED);
  });

  test("학기를 운영하는 학교의 미등록 구성원, 학부모 계정, 다른 학교 사람은 막힌다", async () => {
    await expect(open(person(), { running: true })).rejects.toMatchObject(REFUSED);
    await expect(open(person({ isParent: true }))).rejects.toMatchObject(REFUSED);
    await expect(open(manager, {}, "member", schoolPlace(OTHER))).rejects.toMatchObject(REFUSED);
    await expect(open(person({ auth: "manager", schools: [{ school: SCHOOL, schoolAuth: "member" }] }), { permission: { teacher: true } })).rejects.toMatchObject(REFUSED);
    expect((await open(manager, { running: true })).role).toBe("teacher");
  });

  test("학교 AI나 학원 AI가 꺼져 있으면 막힌다", async () => {
    await expect(open(manager, { school: { aiEnabled: false } })).rejects.toMatchObject({ code: "AI_NOT_ENABLED" });
    await expect(open(manager, { academy: { aiEnabled: false } })).rejects.toMatchObject({ code: "AI_NOT_ENABLED" });
  });

  test("따로 열어 준 입구가 아니면 학기가 필요하다", async () => {
    await expect(open(manager, {}, false)).rejects.toMatchObject({ status: 400 });
    await expect(open(person(), {}, "staff")).rejects.toMatchObject(REFUSED);
    await expect(resolveMcpAccess("demo", manager, PLACE, deps({ academy: { alterMcpEnabled: true } }))).rejects.toMatchObject({ status: 400 });
    await expect(resolveAlterContext("demo", manager, PLACE, { runner: "schedule", deps: {} })).rejects.toMatchObject({ status: 400 });
  });

  test("수업·평가·기록·검색과 사용자 정의 스킬은 학기가 필요하다", () => {
    for (const skill of ["syllabus-draft", "evaluation-draft", "archive-draft", "search"]) expect(entryOf({ skill }).allowSchool).toBe(false);
    expect(entryOf({ skill: "agent", customSkillId: "x" })).toEqual({ allowStudent: false, allowSchool: false });
    expect(entryOf({ skill: "agent" })).toEqual({ allowStudent: true, allowSchool: "member" });
    expect(entryOf({ skill: "form-draft" }).allowSchool).toBe("staff");
  });
});

describe("도구", () => {
  const gateFor = (user, isSchoolManager) => buildSkillGate({ user, registration: null, isSchoolManager, academy: ON, school: { _id: SCHOOL }, place: PLACE, seasonId: "" });
  const decide = (gate, meta) => evaluateSkillAccess({ actor: gate.actor, flags: gate.flags, capability: meta, phase: "list" });
  const all = [...listTools().map((tool) => tool.meta), ...DISPATCH_SKILLS];

  test("표에 적은 이름은 모두 실제 도구나 스킬이다", () => {
    const known = new Set([...all.map((meta) => meta.id), "agent", "chat", "use_skill", "image-draft"]);
    expect(WITHOUT_SEASON_IDS.filter((id) => !known.has(id))).toEqual([]);
    expect(new Set(WITHOUT_SEASON_IDS).size).toBe(WITHOUT_SEASON_IDS.length);
  });

  test("표에 없는 도구는 관리자에게도 닫혀 있다", () => {
    const gate = gateFor(manager, true);
    for (const meta of all.filter((one) => !withoutSeason(one.id))) expect([meta.id, decide(gate, meta).reasonCode]).toEqual([meta.id, "SEASON_REQUIRED"]);
  });

  test("구성원에게는 구성원 도구만 열리고, 계정 등급이 매니저여도 이 학교 관리자가 아니면 구성원이다", () => {
    for (const gate of [gateFor(person(), false), gateFor(person({ auth: "manager" }), false)]) {
      expect(gate.actor.role).toBe("member");
      const opened = all.filter((meta) => decide(gate, meta).decision !== "deny").map((meta) => meta.id);
      expect(opened.filter((id) => withoutSeason(id) !== "member")).toEqual([]);
      expect(opened).toEqual(expect.arrayContaining(["create_calendar_event", "write_post", "write_document", "read_board_posts"]));
    }
  });

  test("학생의 평가·기록·명부와 메시지, 등록을 다루는 도구는 열지 않는다", () => {
    for (const id of ["get_my_students", "get_course_evaluations", "save_course_evaluations", "get_student_records", "save_student_records", "remove_student_records", "search_school_data", "manage_registrations", "manage_course", "send_direct_message", "manage_schedule", "manage_permission_exceptions"]) {
      expect(withoutSeason(id)).toBe("");
    }
    for (const tool of listTools().filter((one) => one.studentData && withoutSeason(one.name) === "member")) {
      expect(["get_current_screen", "count_screen_rows", "read_board_posts"]).toContain(tool.name);
    }
  });

  test("학기가 있는 턴의 판정은 그대로다", () => {
    const gate = buildSkillGate({ user: person(), registration: { role: "teacher" }, academy: ON, school: { _id: SCHOOL }, season: { _id: SEASON }, seasonId: SEASON });
    expect(gate.flags.schoolPlace).toBe(false);
    const meta = all.find((one) => one.id === "get_my_students");
    expect(decide(gate, meta).decision).toBe("allow");
  });
});

describe("도구 문맥과 저장", () => {
  test("화면이 보낸 학기는 학기 없는 턴의 도구 문맥에 들어가지 않는다", () => {
    const { ctx } = prepareAlterAgentCall({
      academyId: "demo", user: person(), academy: { aiProvider: "openai" }, season: null, school: { _id: SCHOOL }, registration: null,
      context: { seasonId: SEASON }, message: "안녕",
    });
    expect(ctx).toMatchObject({ seasonId: "", place: PLACE });
  });

  test("카드를 누를 때 도구 표를 다시 보고, 학기가 필요한 저장은 하지 않는다", async () => {
    const access = { academy: ON, season: null, registration: null, school: { _id: SCHOOL } };
    const press = (user, skillId) =>
      commitWrite({ academyId: "demo", user, record: { skillId, payload: { seasonId: PLACE, input: {} } } }, { resolveAccess: async () => access });
    expect(await press(manager, "save_course_evaluations")).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(await press(person(), "manage_board")).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(await press(manager, "manage_board")).toMatchObject({ ok: false, code: "INVALID" });
  });
});

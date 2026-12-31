/**
 * 쓰기 도구의 학교 간·학생·확인 카드 권한 시험(#865).
 * 표: policy/writeToolAccess.js. 몽고 없이 돈다(접근 판정은 실제 resolveAlterContext에 가짜 조회를 넣는다).
 */

import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { resolveAlterContext } from "../access.js";
import { evaluateSkillAccess } from "../skillGate.js";
import { ROUTE_GUARDS_COVERED, WRITE_TOOL_ACCESS } from "../writeToolAccess.js";
import { getTool, listTools } from "../../tools/registry.js";
import { commitWrite } from "../../tools/writeConfirm.js";
import { callController } from "../../tools/lib/controllerCall.js";
import { redeemDispatch, resetDispatchState } from "../../skills/dispatch.js";
import { issueCard } from "../../skills/confirmationStore.js";

const root = process.cwd();
const read = (rel) => readFileSync(join(root, rel), "utf8");
const toolsDir = "src/alter/tools";

const writeTools = () => listTools().filter((tool) => tool.meta.kind === "write");

/**
 * 도구 이름 → 정의 파일(defs/*.tool.js) 글과, 그 파일이 가져오는 tools/lib 파일 글.
 * 여러 도구가 같은 권한 판정을 lib(예: schoolAiAccess.js)에 두면 그 판정도 도구 안에 있는 것으로 본다.
 */
const withLibs = (text) => {
  const libs = [...text.matchAll(/from "\.\.\/lib\/([\w-]+\.js)"/g)].map((m) => read(`${toolsDir}/lib/${m[1]}`));
  return [text, ...libs].join("\n");
};
const toolSources = (() => {
  const out = {};
  for (const file of readdirSync(join(root, toolsDir, "defs"))) {
    if (!file.endsWith(".tool.js")) continue;
    const text = withLibs(read(`${toolsDir}/defs/${file}`));
    const name = text.match(/name: "([a-z0-9_]+)"/)?.[1];
    if (name) out[name] = { file: `defs/${file}`, text };
  }
  return out;
})();

/** routes/<module>.js에서 컨트롤러 함수마다 붙은 미들웨어. */
const routeGuards = (module) => {
  const text = read(`src/routes/${module}.js`);
  const alias = [...text.matchAll(/import \* as (\w+) from "\.\.\/controllers\/(\w+)\.js"/g)].find((m) => m[2] === module)?.[1];
  const byFn = new Map();
  if (!alias) return byFn;
  for (const call of text.matchAll(/router\.(?:get|post|put|patch|delete)\(([\s\S]*?)\);/g)) {
    const args = call[1].split(",").map((arg) => arg.trim()).filter(Boolean);
    const handler = args[args.length - 1];
    if (!handler.startsWith(`${alias}.`)) continue;
    const fn = handler.slice(alias.length + 1);
    const guards = args.slice(1, -1);
    byFn.set(fn, [...new Set([...(byFn.get(fn) || []), ...guards])]);
  }
  return byFn;
};

describe("쓰기 도구 권한 위치 표(#865)", () => {
  it("레지스트리의 쓰기 도구가 모두 표에 있고, 표에는 없는 도구가 없다", () => {
    expect(writeTools().map((tool) => tool.name).sort()).toEqual(Object.keys(WRITE_TOOL_ACCESS).sort());
  });

  it("도구마다 누가 할 수 있는지와 어디서 저장하는지가 적혀 있다", () => {
    for (const [name, row] of Object.entries(WRITE_TOOL_ACCESS)) {
      expect([name, typeof row.who === "string" && row.who.length > 0]).toEqual([name, true]);
      expect([name, Boolean(row.saves?.length) !== Boolean(row.direct)]).toEqual([name, true]);
    }
  });

  it("적어 둔 컨트롤러를 도구가 실제로 부르고, 그 라우트가 있다", () => {
    const missing = [];
    for (const [name, row] of Object.entries(WRITE_TOOL_ACCESS)) {
      const source = toolSources[name]?.text || "";
      for (const ref of row.saves || []) {
        const [module, fn] = ref.split(".");
        if (!routeGuards(module).has(fn)) missing.push(`${name}: routes/${module}.js 에 ${fn} 라우트 없음`);
        if (!new RegExp(`\\b${fn}\\b`).test(source)) missing.push(`${name}: 도구 파일에 ${fn} 없음`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("라우트 미들웨어마다 도구 안에 같은 판정이 있거나, 이슈와 함께 빈틈으로 적혀 있다", () => {
    const problems = [];
    for (const [name, row] of Object.entries(WRITE_TOOL_ACCESS)) {
      const source = toolSources[name]?.text || "";
      const mirrors = row.mirrors || {};
      const gaps = row.gaps || {};
      const seen = new Set();
      for (const ref of row.saves || []) {
        const [module, fn] = ref.split(".");
        for (const guard of routeGuards(module).get(fn) || []) {
          if (ROUTE_GUARDS_COVERED.has(guard)) continue;
          seen.add(guard);
          if (gaps[guard]) continue;
          if (!mirrors[guard]) problems.push(`${name}: ${module}.${fn}의 ${guard} 짝이 없음`);
          else if (!new RegExp(`\\b${mirrors[guard]}\\b`).test(source)) problems.push(`${name}: ${mirrors[guard]} 가 도구 파일에 없음`);
        }
      }
      // 라우트에서 빠진 미들웨어의 짝·빈틈이 표에 남지 않게 한다.
      for (const guard of [...Object.keys(mirrors), ...Object.keys(gaps)]) {
        if (!seen.has(guard)) problems.push(`${name}: ${guard} 는 이 도구가 부르는 라우트에 없음`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("라우트 미들웨어를 도구가 다시 보지 않는 빈틈이 없다(새 빈틈은 이슈와 함께 적는다)", () => {
    const gaps = Object.entries(WRITE_TOOL_ACCESS).flatMap(([name, row]) => Object.keys(row.gaps || {}).map((guard) => `${name}:${guard}`));
    expect(gaps).toEqual([]);
  });

  it("도구 안 판정으로 적은 함수가 그 파일에 있다", () => {
    const missing = [];
    for (const [name, row] of Object.entries(WRITE_TOOL_ACCESS)) {
      for (const [file, symbols] of Object.entries(row.checks || {})) {
        const text = read(`${toolsDir}/${file}`);
        for (const symbol of symbols) if (!new RegExp(`\\b${symbol}\\b`).test(text)) missing.push(`${name}: ${file} 에 ${symbol} 없음`);
      }
    }
    expect(missing).toEqual([]);
  });
});

// ── 실행 직전 공통 게이트: 실제 레지스트리 도구마다 ───────────────────────────
const ALL_FLAGS = {
  webSearchEnabled: true,
  imageGenEnabled: true,
  alterEventTriggersEnabled: true,
  alterStudentModeEnabled: true,
  alterDmEnabled: true,
  alterDmReadEnabled: true,
  alterDirectMessageEnabled: true,
  chatEnabled: true,
  alterGoogleCalendarEnabled: true,
  alterExternalMcpEnabled: true,
  alterGoogleDriveEnabled: true,
  boardUsable: true,
  boardEnabled: true,
  plans: { ctrl: { enabled: true }, shift: { enabled: true } },
};

const access = ({ role, studentMode = true, auth = "member" } = {}) => async () => ({
  academy: { ...ALL_FLAGS, alterStudentModeEnabled: studentMode },
  season: { _id: "season-a", isActivated: true, school: "school-a" },
  school: { _id: "school-a" },
  registration: role ? { role } : null,
  user: { auth },
});

/** commit을 가짜로 바꿔, 게이트를 지나 저장까지 갔는지만 본다. */
const withCommitSpy = async (name, run) => {
  const tool = getTool(name);
  const spy = jest.spyOn(tool, "commit").mockResolvedValue({ summary: "저장" });
  try {
    const out = await run();
    // mockRestore가 부른 기록을 지우므로 먼저 옮겨 둔다.
    return { out, spy: { mock: { calls: [...spy.mock.calls] } } };
  } finally {
    spy.mockRestore();
  }
};

const record = (name) => ({ skillId: name, payload: { kind: "tool", input: {}, seasonId: "season-a" } });

describe("실행 직전 게이트: 쓰기 도구 표(#865)", () => {
  const student = { _id: "stu-1", auth: "member", userName: "학생" };
  const member = { _id: "mem-1", auth: "member", userName: "등록 없음" };

  it("학생을 막는 도구는 학생 모드가 켜져 있어도 카드를 눌러도 저장하지 않는다", async () => {
    const leaked = [];
    for (const tool of writeTools().filter((one) => one.meta.studentAllowed !== true)) {
      const { out, spy } = await withCommitSpy(tool.name, () =>
        commitWrite({ academyId: "acad", user: student, record: record(tool.name) }, { resolveAccess: access({ role: "student" }) })
      );
      if (out.code !== "FORBIDDEN" || spy.mock.calls.length) leaked.push(tool.name);
    }
    expect(leaked).toEqual([]);
  });

  it("학생 모드가 꺼진 학원에서는 학생에게 열린 도구도 저장하지 않는다", async () => {
    const leaked = [];
    for (const tool of writeTools()) {
      const { out, spy } = await withCommitSpy(tool.name, () =>
        commitWrite(
          { academyId: "acad", user: student, record: record(tool.name) },
          { resolveAccess: access({ role: "student", studentMode: false }) }
        )
      );
      if (out.code !== "FORBIDDEN" || spy.mock.calls.length) leaked.push(tool.name);
    }
    expect(leaked).toEqual([]);
  });

  // 학생 기록 저장은 양식이 학생에게 연 자기 기록만 판정으로 걸러 연다(#1149, services/archiveAuthority.js).
  // 활동에 내 응답 내기는 학생이 화면에서 하는 제출과 같다(#1362, 컨트롤러가 응답 대상인지 판정).
  it("학생에게 열린 쓰기는 본인 일정·리마인더·설정·댓글·자기 기록뿐이다", () => {
    const open = writeTools()
      .filter((tool) => evaluateSkillAccess({ actor: { role: "student", student: true }, flags: ALL_FLAGS, capability: tool.meta }).decision === "allow")
      .map((tool) => tool.name)
      .sort();
    expect(open).toEqual(["change_setting", "comment_post", "create_calendar_event", "create_reminder", "delete_my_calendar_event", "manage_reminder", "remove_student_records", "save_student_records", "submit_form_response", "update_my_calendar_event"]);
  });

  it("이 학기 등록도 학교 관리 권한도 없는 계정은 어떤 쓰기도 저장하지 않는다", async () => {
    const leaked = [];
    for (const tool of writeTools()) {
      const { out, spy } = await withCommitSpy(tool.name, () =>
        commitWrite({ academyId: "acad", user: member, record: record(tool.name) }, { resolveAccess: access({ role: "" }) })
      );
      if (out.code !== "FORBIDDEN" || spy.mock.calls.length) leaked.push(tool.name);
    }
    expect(leaked).toEqual([]);
  });

  it("카드를 누를 때 학교를 찾지 못하면 저장하지 않는다", async () => {
    const leaked = [];
    for (const tool of writeTools()) {
      const { out, spy } = await withCommitSpy(tool.name, () =>
        commitWrite(
          { academyId: "acad", user: { _id: "t-1", auth: "member" }, record: record(tool.name) },
          { resolveAccess: async () => ({ ...(await access({ role: "teacher" })()), school: null }) }
        )
      );
      if (out.ok || spy.mock.calls.length) leaked.push(tool.name);
    }
    expect(leaked).toEqual([]);
  });
});

// ── 다른 학교: 실제 접근 판정(resolveAlterContext)에 가짜 조회를 넣는다 ─────────────
const SCHOOL_A = "aaaaaaaaaaaaaaaaaaaaaaaa";
const SCHOOL_B = "bbbbbbbbbbbbbbbbbbbbbbbb";
const SEASON_A = "a1a1a1a1a1a1a1a1a1a1a1a1";
const SEASON_B = "b1b1b1b1b1b1b1b1b1b1b1b1";
const SECRET_SCHOOL = "비밀중학교";

const fakeDb = {
  findAcademy: async () => ({ academyId: "acad", aiEnabled: true, aiApiKey: "k", ...ALL_FLAGS }),
  findSeason: async (id) =>
    ({
      [SEASON_A]: { _id: SEASON_A, school: SCHOOL_A, isActivated: true, aiSettings: { enabled: true, permission: { teacher: true } } },
      [SEASON_B]: { _id: SEASON_B, school: SCHOOL_B, isActivated: true, aiSettings: { enabled: true, permission: { teacher: true } } },
    })[id] || null,
  findSchool: async (id) => ({ _id: id, schoolName: id === SCHOOL_B ? SECRET_SCHOOL : "우리중학교", aiEnabled: true, aiBySchool: true }),
  // 이 교사는 A 학교 학기에만 등록되어 있다.
  findRegistration: async (seasonId) => (String(seasonId) === SEASON_A ? { role: "teacher", season: SEASON_A } : null),
};

const realAccess = (academyId, user, seasonId, options) =>
  resolveAlterContext(academyId, user, seasonId, { ...options, deps: fakeDb });

describe("다른 학교 학기의 카드(#865)", () => {
  const teacherA = { _id: "t-a", auth: "member", userName: "교사", schools: [{ school: SCHOOL_A, schoolAuth: "manager" }] };
  const cardIn = (name, seasonId) => ({ skillId: name, payload: { kind: "tool", input: {}, seasonId } });

  it("A 학교 관리자라도 B 학교 학기의 쓰기는 어느 도구도 저장하지 않고, B 학교 이름을 말하지 않는다", async () => {
    const leaked = [];
    for (const tool of writeTools()) {
      const { out, spy } = await withCommitSpy(tool.name, () =>
        commitWrite({ academyId: "acad", user: teacherA, record: cardIn(tool.name, SEASON_B) }, { resolveAccess: realAccess })
      );
      // 공통 게이트보다 먼저, 접근 판정이 "이 학기 등록이 없다"로 막는다(학교 이름도 학교가 있는지도 말하지 않는다).
      const blockedAtAccess = out.code === "NOT_FOUND" && out.message === "학기 등록을 찾을 수 없습니다.";
      if (!blockedAtAccess || spy.mock.calls.length || String(out.message || "").includes(SECRET_SCHOOL)) leaked.push(`${tool.name}:${out.code}`);
    }
    expect(leaked).toEqual([]);
  });

  it("자기 학교 학기의 카드는 같은 판정을 지나 저장까지 간다(위 시험이 모든 것을 막아서 통과한 것이 아님을 본다)", async () => {
    const tool = getTool("create_reminder");
    const { out, spy } = await withCommitSpy(tool.name, () =>
      commitWrite(
        {
          academyId: "acad",
          user: teacherA,
          record: { skillId: tool.name, payload: { kind: "tool", input: { title: "회의 준비", date: "2099-01-05", time: "08:00" }, seasonId: SEASON_A } },
        },
        { resolveAccess: realAccess }
      )
    );
    expect(out).toMatchObject({ ok: true });
    expect(spy.mock.calls).toHaveLength(1);
    expect(spy.mock.calls[0][0]).toMatchObject({ schoolId: SCHOOL_A });
  });
});

// ── 확인 카드: 만든 사람과 누르는 사람 ─────────────────────────────────────
describe("확인 카드는 만든 계정만, 그 학원에서만 누른다(#865)", () => {
  beforeEach(() => resetDispatchState());

  const issue = (name) =>
    issueCard({
      academyId: "acad-1",
      ctx: { user: { _id: "maker" }, schoolId: SCHOOL_A },
      skillId: name,
      stage: "before_execute",
      request: "요청",
      summary: "요약",
      title: "제목",
      payload: { kind: "tool", input: {}, seasonId: SEASON_A },
    });

  it("다른 계정은 어느 쓰기 도구의 카드도 누를 수 없고, 카드는 그대로 남는다", async () => {
    const leaked = [];
    for (const tool of writeTools()) {
      const card = await issue(tool.name);
      const { out, spy } = await withCommitSpy(tool.name, () =>
        redeemDispatch({ academyId: "acad-1", actorId: "someone", user: { _id: "someone" }, confirmationId: card.id, action: "proceed" })
      );
      if (out.code !== "FORBIDDEN" || spy.mock.calls.length) leaked.push(tool.name);
      // 다른 계정이 눌러 본 뒤에도 만든 사람은 취소할 수 있다(카드를 쓴 것으로 바꾸지 않았다).
      const cancel = await redeemDispatch({ academyId: "acad-1", actorId: "maker", user: { _id: "maker" }, confirmationId: card.id, action: "cancel" });
      if (!cancel.ok) leaked.push(`${tool.name}:spent`);
    }
    expect(leaked).toEqual([]);
  });

  it("다른 학원에서는 카드를 찾지 못한다", async () => {
    const card = await issue("create_reminder");
    const out = await redeemDispatch({ academyId: "acad-2", actorId: "maker", user: { _id: "maker" }, confirmationId: card.id, action: "proceed" });
    expect(out).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  it("거절 문구는 다른 계정·학교가 있는지 알려 주지 않는다", async () => {
    const card = await issue("create_reminder");
    const other = await redeemDispatch({ academyId: "acad-1", actorId: "someone", user: { _id: "someone" }, confirmationId: card.id, action: "proceed" });
    const none = await redeemDispatch({ academyId: "acad-1", actorId: "someone", user: { _id: "someone" }, confirmationId: "nope", action: "proceed" });
    for (const out of [other, none]) {
      expect(out.message).not.toMatch(/maker|aaaaaaaa|우리중학교/);
    }
  });
});

describe("컨트롤러 거절 문구(#865)", () => {
  it("403은 컨트롤러 본문을 그대로 옮기지 않는다", async () => {
    const handler = async (req, res) => res.status(403).send({ message: `${SECRET_SCHOOL} 학교의 보드입니다` });
    await expect(callController(handler, { user: { _id: "u", academyId: "acad" }, forbidden: "이 보드를 고칠 권한이 없습니다." })).rejects.toThrow(
      "이 보드를 고칠 권한이 없습니다."
    );
    const plain = async (req, res) => res.status(403).send({ message: `${SECRET_SCHOOL}` });
    await expect(callController(plain, { user: { _id: "u", academyId: "acad" } })).rejects.not.toThrow(SECRET_SCHOOL);
  });
});

describe("보드 기능 스위치(#865에서 찾은 빈틈)", () => {
  const manager = { _id: "m-1", auth: "member", schools: [{ school: "school-a", schoolAuth: "manager" }] };
  const boardAccess = (academy, school) => async () => ({
    academy: { ...ALL_FLAGS, ...academy },
    season: { _id: "season-a", isActivated: true, school: "school-a" },
    school: { _id: "school-a", ...school },
    registration: { role: "teacher" },
  });
  const run = (academy, school) =>
    withCommitSpy("manage_board", () =>
      commitWrite(
        { academyId: "acad", user: manager, record: { skillId: "manage_board", payload: { kind: "tool", input: { action: "create", name: "새 보드" }, seasonId: "season-a" } } },
        { resolveAccess: boardAccess(academy, school) }
      )
    );

  it("학원 보드 기능, Shift 요금제, 학교 보드 기능 중 하나라도 꺼져 있으면 카드를 눌러도 보드를 바꾸지 않는다", async () => {
    for (const [academy, school] of [
      [{ boardEnabled: false }, {}],
      [{ plans: { ctrl: { enabled: true }, shift: { enabled: false } } }, {}],
      [{}, { boardEnabled: false }],
    ]) {
      const { out, spy } = await run(academy, school);
      expect(out).toMatchObject({ ok: false, code: "FORBIDDEN" });
      expect(out.message).toMatch(/보드 기능/);
      expect(spy.mock.calls).toHaveLength(0);
    }
  });

  it("모두 켜져 있으면 같은 판정을 지나 도구까지 간다", async () => {
    const { out, spy } = await run({}, {});
    expect(out).toMatchObject({ ok: true });
    expect(spy.mock.calls).toHaveLength(1);
  });

  it("목록에서도 보드 기능이 꺼진 학교에는 보드 도구를 내놓지 않는다", () => {
    const meta = getTool("manage_board").meta;
    const actor = { role: "manager", schoolManager: true };
    expect(evaluateSkillAccess({ actor, flags: { boardUsable: false }, capability: meta, phase: "list" }).decision).toBe("deny");
    expect(evaluateSkillAccess({ actor, flags: { boardUsable: true }, capability: meta, phase: "list" }).decision).toBe("allow");
  });
});

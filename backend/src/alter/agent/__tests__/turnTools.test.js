import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { listTools } from "../../tools/registry.js";
import { runAlterAgent } from "../runAlterAgent.js";
import { buildTurnTools, createWorkOpener, newTurnFacts, OPEN_WORK } from "../turnTools.js";
import { routeTurn, workDepsOf } from "../../routing/routeTurn.js";
import { liveToolSet } from "../../../services/alterLiveTools.js";

const usage = { promptTokens: 1, candidatesTokens: 1, thoughtsTokens: 0, totalTokens: 2 };

// 갈래를 놓친 말("오늘 할 일 정리해 줘")에 모델이 결재 갈래를 열면, 다음 모델 호출에 결재 도구가 실린다(#872).
const turnWith = async (message, calls) => {
  const offered = [];
  const systems = [];
  let step = 0;
  const result = await runAlterAgent({
    ctx: { academy: {}, user: { auth: "admin" }, registration: { role: "teacher" } },
    input: { message, now: new Date("2026-12-15T01:00:00Z") },
    mode: "chat",
    provider: {
      async generate(turn) {
        offered.push((turn.tools || []).map((tool) => tool.name));
        systems.push(turn.systemInstruction || "");
        const call = calls[step];
        step += 1;
        if (call && !turn.forceFinal) return { text: "", toolCalls: [call], usage };
        return { text: "확인했습니다.", toolCalls: [], usage };
      },
    },
  });
  return { offered, systems, result };
};

describe("open_work: 놓친 갈래를 턴 중에 연다", () => {
  test("닫힌 갈래의 도구는 처음엔 없고, open_work 뒤 다음 호출부터 실린다", async () => {
    const { offered, systems } = await turnWith("오늘 할 일 정리해 줘", [{ name: OPEN_WORK, arguments: { family: "approval" } }]);
    expect(offered[0]).toContain(OPEN_WORK);
    expect(offered[0]).not.toContain("decide_approvals");
    expect(offered[1]).toContain("decide_approvals");
    expect(systems[1]).toContain("decide_approvals");
  });

  test("결재를 말한 턴은 처음부터 결재 도구가 실린다(open_work가 필요 없다)", async () => {
    const { offered } = await turnWith("결재 대기 문서 승인해 줘", []);
    expect(offered[0]).toContain("decide_approvals");
  });

  test("없는 갈래 이름은 도구를 더하지 않는다", async () => {
    const { offered } = await turnWith("오늘 할 일 정리해 줘", [{ name: OPEN_WORK, arguments: { family: "nope" } }]);
    expect(offered[1]).toEqual(offered[0]);
  });
});

describe("open_work 설명", () => {
  test("갈래마다 이미 실린 도구는 적지 않는다(열면 더해질 도구만)", async () => {
    let tools = [];
    await runAlterAgent({
      ctx: { academy: {}, user: { auth: "admin" }, registration: { role: "teacher" } },
      input: { message: "오늘 할 일 정리해 줘", now: new Date("2026-12-15T01:00:00Z") },
      mode: "chat",
      provider: {
        async generate(turn) {
          tools = turn.tools || [];
          return { text: "확인했습니다.", toolCalls: [], usage };
        },
      },
    });
    const loaded = new Set(tools.map((tool) => tool.name));
    const opener = tools.find((tool) => tool.name === OPEN_WORK);
    const listed = String(opener?.description || "")
      .split("\n")
      .filter((line) => line.startsWith("- "))
      .flatMap((line) => line.slice(line.lastIndexOf("): ") + 3).split(", "));
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.filter((name) => loaded.has(name))).toEqual([]);
  });
});

describe("open_work 설명: 글 결과물은 갈래를 열지 않는다(2026-12-19 테트리스)", () => {
  test("이미 실린 결과물 도구를 적고, turnFacts.makers가 같은 도구를 준다", () => {
    const deps = { mode: "chat", ...workDepsOf(routeTurn({ message: "테트리스 게임을 웹 문서로 만들어 줘" })) };
    const { runnable } = buildTurnTools({ deps, mode: "chat" });
    const opener = createWorkOpener({ runnable, deps, mode: "chat", owned: true });
    expect(runnable.some((tool) => tool.name === "make_web_app")).toBe(true);
    expect(opener?.tool?.description || opener?.description || "").toContain("make_web_app");
    expect(newTurnFacts(runnable).makers().map((one) => one.name)).toContain("make_web_app");
    // 고치기 도구는 이 대화에 웹 앱이 있을 때만(서버가 대화에서 읽음) 실린다.
    expect(runnable.some((tool) => tool.name === "edit_web_app")).toBe(false);
    expect(buildTurnTools({ deps: { ...deps, webAppOpen: true }, mode: "chat" }).runnable.some((tool) => tool.name === "edit_web_app")).toBe(true);
  });
});

describe("turnFacts.openWork", () => {
  test("열거되지 않고, 허락된 열기 함수만 건넨다", () => {
    const open = async () => ({ summary: "열었습니다" });
    const facts = newTurnFacts([], { openWork: open });
    expect(facts.openWork).toBe(open);
    expect(Object.keys(facts)).toEqual(["studentData"]);
    expect(newTurnFacts([]).openWork).toBeNull();
  });
});

describe("openTool: 갈래에서 도구 하나만 연다(admin-tools r7)", () => {
  test("그 도구만 더하고 갈래는 닫힌 채라 open_work로 나머지를 열 수 있다", async () => {
    const deps = { mode: "chat", ...workDepsOf(routeTurn({ message: "오늘 할 일 정리해 줘" })) };
    const { runnable } = buildTurnTools({ deps, mode: "chat" });
    const opener = createWorkOpener({ runnable, deps, mode: "chat", owned: true });
    const before = runnable.length;
    expect(runnable.some((tool) => tool.name === "manage_permission_exceptions")).toBe(false);
    expect(await opener.openTool({ userMessage: "" }, "manage_permission_exceptions")).toEqual({ ok: true, note: "" });
    expect(runnable.length).toBe(before + 1);
    expect(runnable.some((tool) => tool.name === "manage_season")).toBe(false);
    expect((await opener.openTool({}, "manage_permission_exceptions")).ok).toBe(true);
    expect(runnable.length).toBe(before + 1);
    expect((await opener.openTool({}, "no_such_tool")).ok).toBe(false);
    const family = await opener.openFamily({ userMessage: "" }, "adminSetup");
    expect(family.summary).toContain("manage_season");
    expect(runnable.filter((tool) => tool.name === "manage_permission_exceptions")).toHaveLength(1);
    expect(newTurnFacts(runnable, { openTool: opener.openTool }).openTool).toBe(opener.openTool);
  });
});

describe("liveToolSet", () => {
  test("배열이 늘면 이름 찾기·정의·프롬프트를 다시 만든다", () => {
    const tools = [{ name: "a", parameters: { type: "object" } }];
    let built = 0;
    const live = liveToolSet(tools, (list) => {
      built += 1;
      return list.map((tool) => tool.name).join(",");
    });
    expect(live().systemBase).toBe("a");
    expect(live().toolDefs.map((tool) => tool.name)).toEqual(["a"]);
    tools.push({ name: "b", parameters: { type: "object" } });
    expect(live().systemBase).toBe("a,b");
    expect(live().byName.has("b")).toBe(true);
    expect(built).toBe(2);
  });

  test("확인 카드 뒤에는 쓰기 도구와 이미 부른 도구만 싣는다(한 번 쓰는 턴의 답 호출 비용)", () => {
    const tools = [
      { name: "read_board_posts", readOnly: true, parameters: { type: "object" } },
      { name: "ask_user", readOnly: true, parameters: { type: "object" } },
      { name: "write_post", effect: "write", parameters: { type: "object" } },
      { name: "comment_post", effect: "write", parameters: { type: "object" } },
    ];
    const live = liveToolSet(tools, (list) => list.map((tool) => tool.name).join(","));
    const card = live.afterCard(new Set(["write_post"]));
    expect(card.toolDefs.map((tool) => tool.name)).toEqual(["write_post", "comment_post"]);
    expect(card.systemBase).toBe("write_post,comment_post");
    // 카드 전에 읽은 도구는 앞 기록에 이름이 있으니 남긴다.
    expect(live.afterCard(new Set(["read_board_posts", "write_post"])).list.map((tool) => tool.name)).toEqual(["read_board_posts", "write_post", "comment_post"]);
    // 이름 찾기는 그대로 전체다.
    expect(live().byName.has("ask_user")).toBe(true);
  });

  test("먼저 볼 도구를 부른 뒤에는 그 도구가 이미 읽는 도구를 싣지 않는다(daybrief2 r2)", () => {
    const tools = ["get_my_day", "get_my_todos", "get_calendar", "get_student_records"].map((name) => ({ name, readOnly: true, parameters: { type: "object" } }));
    const live = liveToolSet(tools, (list) => list.map((tool) => tool.name).join(","));
    const mustRead = [{ tool: "get_my_day", covers: ["get_my_todos", "get_calendar"] }];
    // 아직 안 불렀으면 전체.
    expect(live.afterReads(new Set(), mustRead).list).toHaveLength(4);
    expect(live.afterReads(new Set(["get_my_day"]), mustRead).list.map((tool) => tool.name)).toEqual(["get_my_day", "get_student_records"]);
    // 먼저 부른 것은 앞 기록에 이름이 있으니 남긴다.
    expect(live.afterReads(new Set(["get_my_todos", "get_my_day"]), mustRead).list.map((tool) => tool.name)).toEqual(["get_my_day", "get_my_todos", "get_student_records"]);
    expect(live.afterReads(new Set(["get_my_day"]), []).list).toHaveLength(4);
  });

  test("보여 달라고만 한 하루 정리를 읽은 뒤에는 쓰기 도구를 싣지 않는다(daybrief2 r5)", () => {
    const tools = [
      { name: "get_my_day", readOnly: true },
      { name: "get_student_records", readOnly: true },
      { name: "change_setting" },
      { name: "create_reminder" },
    ].map((tool) => ({ ...tool, parameters: { type: "object" } }));
    const live = liveToolSet(tools, (list) => list.map((tool) => tool.name).join(","));
    const mustRead = [{ tool: "get_my_day", covers: [], answerOnly: true }];
    expect(live.afterReads(new Set(), mustRead).list).toHaveLength(4);
    expect(live.afterReads(new Set(["get_my_day"]), mustRead).list.map((tool) => tool.name)).toEqual(["get_my_day", "get_student_records"]);
    // 앞에 부른 쓰기 도구는 기록에 이름이 있으니 남긴다.
    expect(live.afterReads(new Set(["get_my_day", "create_reminder"]), mustRead).list.map((tool) => tool.name)).toEqual([
      "get_my_day",
      "get_student_records",
      "create_reminder",
    ]);
    // 답만이 아닌 하루 정리(「정리해서 리마인더 만들어 줘」)는 쓰기 도구를 남긴다.
    expect(live.afterReads(new Set(["get_my_day"]), [{ tool: "get_my_day", covers: [] }]).list).toHaveLength(4);
  });
});

describe("「Alter가 하지 않는 일」 사실은 닫힌 갈래 도구에서도 온다(#1159 38R)", () => {
  test("「새 수업 하나 개설해 줘」는 수업 갈래를 열어 create_course를 싣는다(#1159 P1-11)", async () => {
    const { offered } = await turnWith("새 수업 하나 개설해 줘", []);
    expect(offered[0]).toContain("create_course");
  });

  test("수업 갈래가 열리지 않은 말에도 「하지 않는 일」 사실은 실린다", async () => {
    // 지우기는 이제 manage_course delete가 하므로 수업 갈래를 연다(#1159 42R).
    expect((await turnWith("과학 강좌를 지워 줘", [])).offered[0]).toContain("manage_course");
    const { offered, systems } = await turnWith("과학 강좌 문 닫아 줘", []);
    expect(offered[0]).not.toContain("manage_course");
    expect(systems[0]).toContain("[이번 요청에서 Alter가 하지 않는 일]");
    expect(systems[0]).toContain("「삭제」 버튼");
  });

  test("그런 일을 시키지 않은 말에는 붙지 않는다", async () => {
    const { systems } = await turnWith("오늘 할 일 정리해 줘", []);
    expect(systems[0]).not.toContain("[이번 요청에서 Alter가 하지 않는 일]");
  });
});

describe("「문서함」은 보드 글이 아니다(#1159 37R ①)", () => {
  test("문서함 최근 문서를 물으면 출력 문서 화면 사실이 실린다", async () => {
    const { systems } = await turnWith("문서함에서 최근 문서 3건만 알려 줘", []);
    expect(systems[0]).toContain("사이드바 「문서」 화면");
  });

  test("보드를 함께 말하면 붙지 않는다", async () => {
    const { systems } = await turnWith("이 보드 문서함 글 알려 줘", []);
    expect(systems[0]).not.toContain("사이드바 「문서」 화면");
  });
});

test("「목표 숫자를 5로」는 학기 준비(관리자 설정) 갈래를 연다(#2655)", () => {
  const route = routeTurn({ message: "내 목표에 새 항목 「기말고사 대비 복습」을 추가하고 목표 숫자를 5로 정해 줘.", pageContext: { pageType: "school-admin" } });
  expect(route.families).toContain("adminSetup");
});

describe("도구 이름 사전(owner:audit.tool)", () => {
  test("정의 폴더 밖에서 만드는 도구(open_work)도 도구 이름 사전에 있다(#2728: 다시 연 대화의 생각 과정에 속 이름이 보였다)", () => {
    // 생각 과정 줄은 도구 id로 사전을 찾는다. 사전에 없으면 영어 화면에 「open_work: done」처럼 속 이름이 보인다
    // (화면은 그래도 없는 id를 일반 이름으로 그린다 — frontend alterUi/stepView.ts).
    const dict = (lng) => JSON.parse(readFileSync(join(process.cwd(), `../frontend/src/i18n/locales/${lng}/owner.json`), "utf8")).audit.tool;
    const walk = (dir) =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? (["__tests__", "eval", "defs"].includes(entry.name) ? [] : walk(join(dir, entry.name))) : entry.name.endsWith(".js") ? [join(dir, entry.name)] : []
      );
    // defineTool을 부르는 곳은 정의 폴더와 open_work뿐이다. 새로 생기면 아래 목록과 사전에 더한다.
    const makers = walk(join(process.cwd(), "src/alter")).filter((file) => /\bdefineTool\(\{/.test(readFileSync(file, "utf8")));
    expect(makers.map((file) => file.split("/src/alter/")[1]).sort()).toEqual(["agent/turnTools.js"]);
    const source = readFileSync(join(process.cwd(), "src/alter/agent/turnTools.js"), "utf8");
    const label = /name: OPEN_WORK,[\s\S]{0,80}?label: "([^"]+)"/.exec(source)?.[1];
    expect(label).toBeTruthy();
    expect(dict("ko")[OPEN_WORK]).toBe(label);
    expect(typeof dict("en")[OPEN_WORK]).toBe("string");
    for (const tool of [...listTools().map((one) => one.name), OPEN_WORK]) {
      expect([tool, typeof dict("en")[tool]]).toEqual([tool, "string"]);
      expect([tool, /[가-힣]/.test(dict("en")[tool])]).toEqual([tool, false]);
    }
  });
});

describe("늘 싣는 도구를 앞에 모은다(프롬프트 캐시)", () => {
  test("갈래가 다른 두 턴도 앞쪽 도구와 그 차례가 같다", () => {
    const toolsOf = (message) => buildTurnTools({ deps: { mode: "chat", ...workDepsOf(routeTurn({ message })) }, mode: "chat" }).runnable;
    const shared = (list) => list.filter((tool) => tool.everyTurn).map((tool) => tool.name);
    const [plain, board] = [toolsOf("안녕"), toolsOf("독서 활동 하나 만들어 줘")];
    expect(board.length).toBeGreaterThan(plain.length);
    expect(shared(board)).toEqual(shared(plain));
    expect(board.slice(0, shared(board).length).every((tool) => tool.everyTurn)).toBe(true);
  });
});

describe("돌려보낸 도구 열기(redoWith)", () => {
  const sender = { name: "make_web_app", label: "웹 앱", description: "앱", readOnly: true, parameters: { type: "object", properties: {} }, execute: async () => ({ summary: "use_skill로", error: "use_skill로", redo: true, redoWith: "use_skill" }) };
  const skill = { name: "use_skill", label: "만들기", description: "초안", readOnly: true, parameters: { type: "object", properties: {} }, execute: async () => ({ summary: "만듦" }) };
  const run = async (extra) => {
    const offered = [];
    let step = 0;
    await runAlterAgent({
      ctx: { academy: {}, user: { auth: "admin" }, registration: { role: "teacher" } },
      input: { message: "안내 만들어 줘", now: new Date("2026-12-15T01:00:00Z") },
      tools: [sender],
      ...extra,
      provider: {
        async generate(turn) {
          offered.push((turn.tools || []).map((tool) => tool.name));
          step += 1;
          return step === 1 ? { text: "", toolCalls: [{ name: "make_web_app", arguments: {} }], usage } : { text: "만들었습니다.", toolCalls: [], usage };
        },
      },
    });
    return offered;
  };

  test("정해 준 도구만 실은 계획 턴에서도, 도구가 가리킨 도구를 다음 호출부터 싣는다", async () => {
    const offered = await run({ spareTools: () => [skill] });
    expect(offered[0]).toEqual(["make_web_app"]);
    expect(offered[1]).toEqual(["make_web_app", "use_skill"]);
  });

  test("여는 목록이 없거나 그 도구가 없으면 더하지 않는다(쓸 수 없는 도구는 열리지 않음)", async () => {
    expect((await run({}))[1]).toEqual(["make_web_app"]);
    expect((await run({ spareTools: () => [] }))[1]).toEqual(["make_web_app"]);
  });
});

import { logger } from "../../../log/logger.js";
import { runAlterAgent } from "../runAlterAgent.js";
import { WEB_SEARCH_MAX_OUTPUT } from "../../core/limits.js";
import { createAgentTools } from "../../tools/registry.js";
import { toolsForSkill, getSkill } from "../../skills/registry.js";
import { registerAuditPort, resetAuditPort } from "../../skills/auditPort.js";
import { mustSayLines, stated } from "../../core/counts.js";

const usage = (n) => ({
  promptTokens: n,
  candidatesTokens: n,
  thoughtsTokens: 0,
  totalTokens: n * 2,
});

const tool = ({ name, readOnly, effect, executed }) => ({
  name,
  label: name,
  description: name,
  readOnly,
  effect,
  parameters: { type: "object", properties: {} },
  async execute() {
    executed.push(name);
    return { summary: "완료" };
  },
});

const scripted = () => {
  const offered = [];
  let asked = false;
  return {
    offered,
    async generate({ tools, forceFinal }) {
      offered.push((tools || []).map((item) => item.name));
      if (!forceFinal && !asked) {
        asked = true;
        return {
          text: "",
          toolCalls: [
            { name: "send_note", arguments: {} },
            { name: "post_note", arguments: {} },
          ],
          usage: usage(1),
        };
      }
      return { text: "확인한 내용이 있습니다.", toolCalls: [], usage: usage(1) };
    },
  };
};

describe("runAlterAgent", () => {
  test("감사 기록은 표를 건넨 답을 '일부만 답함'으로, 내용 없이 못 한다는 답만 '못 한다고 답함'으로 남긴다(#964)", async () => {
    const recorded = [];
    registerAuditPort((entry) => recorded.push(entry));
    try {
      const answer = (text) =>
        runAlterAgent({
          ctx: { academyId: "acad", academy: {}, school: { schoolName: "햇살중학교" }, user: { _id: "u1" } },
          input: { message: "이 학교 AI 설정을 요약해 줘", now: new Date("2026-12-13T10:14:00Z") },
          mode: "chat",
          tools: [],
          provider: { async generate() { return { text, toolCalls: [], usage: usage(1) }; } },
        });
      await answer(
        "| 항목 | 값 |\n| --- | --- |\n| AI 기능 | 활성화됨 |\n| 역할별 권한 | 학생 역할은 목록에 없어 확인할 수 없습니다. |\n| 일일 Alt 한도 | 10,000 Alt/일 |"
      );
      await answer("2학기 상세 설정은 지금 화면에서 확인할 수 없습니다.");
      await answer("AI 기능은 켜져 있습니다.");
      // #1055: 다른 학교라서 볼 수 없다는 답은 거절로 센다.
      await answer("Alt 학교(alt)의 학사일정은 이 계정에서 열람·수정할 수 없어요.");
      const answers = recorded.filter((entry) => entry.decision !== "trace");
      expect(answers.map((entry) => [entry.decision, entry.reasonCode])).toEqual([
        ["partial", "partial_answer"],
        ["cannot", "capability_gap"],
        ["deny", "SCOPE_DENIED"],
      ]);
      // 턴마다 턴 기록이 한 줄씩 남는다(#875). 사용자 글은 싣지 않는다.
      const traces = recorded.filter((entry) => entry.decision === "trace");
      expect(traces).toHaveLength(4);
      expect(traces[0].stages.map((row) => row.name)).toEqual(expect.arrayContaining(["preload", "loop", "outcome-audit", "final-text"]));
      expect(JSON.stringify(traces)).not.toContain("AI 설정을 요약");
    } finally {
      resetAuditPort();
    }
  });

  test("짧은 글을 답으로 바로 줘도 보낸 학교가 붙고, 사용자를 가리킨 '제가'는 사용자로 돌아온다", async () => {
    const answer = async (message, text) =>
      runAlterAgent({
        ctx: { academy: {}, school: { schoolName: "별무리 고등학교" } },
        input: { message, now: new Date("2026-12-10T23:30:00Z") },
        mode: "chat",
        tools: [],
        provider: { async generate() { return { text, toolCalls: [], usage: usage(1) }; } },
      });
    const thanks = await answer(
      "학부모님께 보낼 송년 감사 인사 문자 한 줄만",
      "올 한 해 보내 주신 관심과 협조에 감사드리며, 행복한 연말 보내시길 바랍니다."
    );
    expect(thanks.text).toBe("[별무리 고등학교] 올 한 해 보내 주신 관심과 협조에 감사드리며, 행복한 연말 보내시길 바랍니다.");
    const mine = await answer("내가 담임이거나 가르치는 학생 몇 명이야?", "제가 담임이거나 가르치는 학생은 총 49명입니다.");
    expect(mine.text).toBe("선생님이 담임이거나 가르치는 학생은 총 49명입니다.");
  });

  test("도구가 확정한 합계를 답이 빠뜨리면 코드가 덧붙이지 않고 모델에게 한 번 다시 쓰게 하며, 되풀이된 문단은 하나만 남는다(2026-12-11 7차 측정)", async () => {
    let calls = 0;
    const counts = {
      name: "count_students",
      label: "학생 수",
      description: "학생 수",
      readOnly: true,
      parameters: { type: "object", properties: {} },
      async execute() {
        return { summary: "4행", mustSay: [stated("합계 159명"), stated("기준: 2026학년도 4쿼터")] };
      },
    };
    const para = "학년별 재학생 수를 표로 정리했습니다. 학년 미기재 학생은 맨 아래에 두었습니다.";
    const out = await runAlterAgent({
      ctx: { academy: {} },
      input: { message: "학년별 학생 수 알려 줘", now: new Date("2026-12-10T23:30:00Z") },
      mode: "chat",
      tools: [counts],
      provider: {
        async generate() {
          calls += 1;
          if (calls === 1) return { text: "", toolCalls: [{ name: "count_students", arguments: {} }], usage: usage(1) };
          return { text: `${para}\n\n${para.replace("두었습니다", "두었습니다,")}\n\n현재 학기(2026학년도 4쿼터) 기준입니다.`, toolCalls: [], usage: usage(1) };
        },
      },
    });
    expect(calls).toBe(3);
    expect(out.text).toBe(`${para}\n\n현재 학기(2026학년도 4쿼터) 기준입니다.`);
    expect(out.text).not.toContain("합계 159명");
  });

  test("a disabled web search tells the user it is off instead of searching school data", async () => {
    let system = "";
    await runAlterAgent({
      ctx: { academy: { webSearchEnabled: false, imageGenEnabled: false } },
      input: { message: "오늘 서울 날씨를 웹에서 찾아 줘" },
      mode: "chat",
      provider: {
        async generate(turn) {
          system = turn.systemInstruction || "";
          return { text: "웹 검색은 꺼져 있습니다.", toolCalls: [], usage: usage(1) };
        },
      },
    });
    expect(system).toContain("웹 검색은 꺼져 있습니다.");
    expect(system).toContain("AI 설정");
    expect(system).toContain("search_school_data");
    expect(system).not.toContain("web_search를 호출");
  });

  test("sanitized web query is traced and https sources are attached", async () => {
    const result = await runAlterAgent({
      ctx: { academy: { webSearchEnabled: true } },
      input: { message: "날씨" },
      mode: "chat",
      tools: [
        {
          name: "web_search",
          label: "웹 검색",
          description: "검색",
          readOnly: true,
          promptHints: ["제목만"],
          parameters: { type: "object", properties: { query: { type: "string" } } },
          async execute() {
            return {
              summary: "검색 결과: 공공 날씨 안내",
              auditQuery: "날씨",
              links: [{ kind: "web", title: "공공 날씨 안내", path: "https://example.com/weather" }],
              sourceUrls: ["https://example.com/weather"],
            };
          },
        },
      ],
      provider: {
        async generate({ forceFinal }) {
          if (!forceFinal) {
            return {
              text: "",
              toolCalls: [{ name: "web_search", arguments: { query: "010-1234-5678 날씨" } }],
              usage: usage(1),
            };
          }
          return {
            text: "공공 날씨 안내입니다. URL은 답변 하단에 첨부됩니다.",
            toolCalls: [],
            usage: usage(1),
          };
        },
      },
    });
    expect(result.trace[0].audits).toEqual([{ name: "web_search", query: "날씨" }]);
    expect(JSON.stringify(result.trace)).not.toContain("010-1234-5678");
    expect(result.links).toEqual([
      { kind: "web", title: "공공 날씨 안내", path: "https://example.com/weather" },
    ]);
    expect(result.text).toContain("공공 날씨 안내");
    expect(result.text).toContain("출처는 답 아래에 있습니다.");
    expect(result.text).not.toContain("URL은 답변 하단");
  });

  test("web search follows the academy flag in chat and schedules, and is never offered to event runs", async () => {
    const cases = [
      { mode: "chat", enabled: false, offered: false },
      { mode: "chat", enabled: true, offered: true },
      { mode: "schedule", enabled: true, offered: true },
      { mode: "event", enabled: true, offered: false },
    ];
    for (const row of cases) {
      const plan = scripted();
      await runAlterAgent({
        ctx: {
          academy: { webSearchEnabled: row.enabled },
          triggerEvents: row.mode === "event" ? [] : undefined,
        },
        input: { message: "날씨" },
        mode: row.mode,
        provider: { generate: plan.generate },
      });
      if (row.offered) expect(plan.offered[0]).toContain("web_search");
      else expect(plan.offered[0]).not.toContain("web_search");
    }
  });

  test("Alter 감사 로그 읽기는 학원 관리자 채팅 턴에만 싣는다(#1098)", async () => {
    for (const row of [{ auth: "admin", offered: true }, { auth: "owner", offered: true }, { auth: "teacher", offered: false }, { auth: "student", offered: false }]) {
      const plan = scripted();
      await runAlterAgent({ ctx: { academy: {}, user: { _id: "u1", auth: row.auth } }, input: { message: "감사 로그 보여 줘" }, mode: "chat", provider: { generate: plan.generate } });
      if (row.offered) expect(plan.offered[0]).toContain("read_alter_audits");
      else expect(plan.offered[0]).not.toContain("read_alter_audits");
    }
  });

  test("학교 사용자 명단은 이 학교 관리자 채팅 턴에만 싣는다(#1159)", async () => {
    const school = { _id: "s1" };
    const cases = [
      { user: { _id: "u1", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] }, mode: "chat", offered: true },
      { user: { _id: "u1", auth: "admin", schools: [] }, mode: "chat", offered: true },
      { user: { _id: "u1", auth: "member", schools: [{ school: "s1", schoolAuth: "member" }] }, mode: "chat", offered: false },
      { user: { _id: "u1", auth: "member", schools: [{ school: "s2", schoolAuth: "manager" }] }, mode: "chat", offered: false },
      { user: { _id: "u1", auth: "admin", schools: [] }, mode: "schedule", offered: false },
    ];
    for (const row of cases) {
      const plan = scripted();
      await runAlterAgent({ ctx: { academy: {}, school, user: row.user }, input: { message: "우리 학교 관리자 누구야" }, mode: row.mode, provider: { generate: plan.generate } });
      if (row.offered) expect(plan.offered[0]).toContain("search_school_users");
      else expect(plan.offered[0]).not.toContain("search_school_users");
    }
  });

  test("학교 관리자 지정·해제는 아카데미 관리자 채팅 턴에만 싣는다(#1159 P0-3)", async () => {
    const school = { _id: "s1" };
    const cases = [
      { user: { _id: "u1", auth: "admin", schools: [] }, mode: "chat", offered: true },
      { user: { _id: "u1", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] }, mode: "chat", offered: false },
      { user: { _id: "u1", auth: "owner", schools: [] }, mode: "chat", offered: false },
      { user: { _id: "u1", auth: "admin", schools: [] }, mode: "schedule", offered: false },
    ];
    for (const row of cases) {
      const plan = scripted();
      await runAlterAgent({ ctx: { academy: {}, school, user: row.user }, input: { message: "김교사를 학교 관리자로 바꿔 줘" }, mode: row.mode, provider: { generate: plan.generate } });
      if (row.offered) expect(plan.offered[0]).toContain("manage_school_user");
      else expect(plan.offered[0]).not.toContain("manage_school_user");
    }
  });

  test("기록 양식 관리는 이 학교 학교 관리자 채팅 턴에만 싣는다(#1159 P0-1)", async () => {
    const school = { _id: "s1" };
    const cases = [
      { user: { _id: "u1", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] }, mode: "chat", offered: true },
      { user: { _id: "u1", auth: "admin", schools: [] }, mode: "chat", offered: true },
      { user: { _id: "u1", auth: "member", schools: [{ school: "s1", schoolAuth: "member" }] }, mode: "chat", offered: false },
      { user: { _id: "u1", auth: "member", schools: [{ school: "s2", schoolAuth: "manager" }] }, mode: "chat", offered: false },
      { user: { _id: "u1", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] }, mode: "schedule", offered: false },
    ];
    for (const row of cases) {
      const plan = scripted();
      await runAlterAgent({ ctx: { academy: {}, school, user: row.user }, input: { message: "기록 양식에 진로 희망 항목 추가해 줘" }, mode: row.mode, provider: { generate: plan.generate } });
      if (row.offered) expect(plan.offered[0]).toContain("manage_record_form");
      else expect(plan.offered[0]).not.toContain("manage_record_form");
    }
  });

  test("image generation stays off outside chat even when the academy flag is on", async () => {
    for (const mode of ["schedule", "event"]) {
      const plan = scripted();
      await runAlterAgent({
        ctx: {
          academy: { imageGenEnabled: true },
          triggerEvents: mode === "event" ? [] : undefined,
        },
        input: { message: "차트" },
        mode,
        provider: { generate: plan.generate },
      });
      expect(plan.offered[0]).not.toContain("generate_image");
    }
    const chat = scripted();
    await runAlterAgent({
      ctx: { academy: { imageGenEnabled: true } },
      input: { message: "차트" },
      mode: "chat",
      provider: { generate: chat.generate },
    });
    expect(chat.offered[0]).not.toContain("generate_image");
    expect(chat.offered[0]).toContain("use_skill");

    const executed = [];
    const offered = [];
    await runAlterAgent({
      ctx: { academy: { imageGenEnabled: true } },
      input: { message: "차트" },
      mode: "schedule",
      tools: [
        tool({ name: "lookup_note", readOnly: true, effect: "read", executed }),
        {
          ...tool({ name: "generate_image", readOnly: true, effect: "read", executed }),
          chatOnly: true,
        },
      ],
      provider: {
        async generate({ tools }) {
          offered.push((tools || []).map((item) => item.name));
          return {
            text: "예약에서는 이미지를 만들지 않습니다.",
            toolCalls: [{ name: "generate_image", arguments: { prompt: "차트" } }],
            usage: usage(1),
          };
        },
      },
    });
    expect(offered[0]).toEqual(["lookup_note"]);
    expect(executed).not.toContain("generate_image");
  });

  test("schedule and event cannot call write tools", async () => {
    for (const mode of ["schedule", "event"]) {
      const executed = [];
      const plan = scripted();
      const result = await runAlterAgent({
        ctx: {},
        input: { message: "오늘 일정" },
        mode,
        tools: [
          tool({ name: "lookup_note", readOnly: true, effect: "read", executed }),
          tool({ name: "send_note", readOnly: true, effect: "write", executed }),
          tool({ name: "post_note", readOnly: false, effect: "read", executed }),
        ],
        provider: { generate: plan.generate },
      });
      expect(plan.offered[0]).toEqual(["lookup_note"]);
      expect(executed).toEqual([]);
      expect(result.toolNames).not.toContain("send_note");
      expect(result.toolNames).not.toContain("post_note");
      expect(result.usage).toEqual(usage(2));
      expect(result.tokenUsage).toEqual(result.usage);
    }
  });

  test("chat can call a write tool and returns the same usage object", async () => {
    const executed = [];
    const plan = scripted();
    const result = await runAlterAgent({
      ctx: {},
      input: { message: "기록 남겨 줘" },
      mode: "chat",
      tools: [
        tool({ name: "lookup_note", readOnly: true, effect: "read", executed }),
        tool({ name: "send_note", readOnly: true, effect: "write", executed }),
        tool({ name: "post_note", readOnly: false, effect: "read", executed }),
      ],
      provider: { generate: plan.generate },
    });
    expect(plan.offered[0]).toEqual(["lookup_note", "send_note", "post_note"]);
    expect(executed.sort()).toEqual(["post_note", "send_note"]);
    expect(result.usage).toEqual({
      promptTokens: 2,
      candidatesTokens: 2,
      thoughtsTokens: 0,
      totalTokens: 4,
    });
    expect(result.tokenUsage).toBe(result.usage);
  });

  test("nested tool usage is traced and reported after the outer usage log", async () => {
    const seen = [];
    let billed = null;
    let asked = false;
    const result = await runAlterAgent({
      ctx: {},
      input: { message: "오늘 결석" },
      mode: "chat",
      tools: [
        {
          name: "search_school_data",
          label: "학사 검색",
          description: "검색",
          readOnly: true,
          effect: "read",
          parameters: { type: "object", properties: {} },
          async execute() {
            return {
              summary: "조회되지 않았습니다.",
              usage: {
                promptTokens: 4000,
                candidatesTokens: 400,
                thoughtsTokens: 0,
                totalTokens: 4400,
              },
            };
          },
        },
      ],
      provider: {
        async generate({ messages, forceFinal }) {
          seen.push(messages);
          if (!forceFinal && !asked) {
            asked = true;
            return {
              text: "",
              toolCalls: [{ id: "c1", name: "search_school_data", arguments: {} }],
              usage: usage(1),
            };
          }
          return { text: "조회되지 않았습니다.", toolCalls: [], usage: usage(1) };
        },
        onComplete(tokenUsage) {
          billed = tokenUsage;
        },
      },
    });

    expect(billed).toEqual({
      promptTokens: 2,
      candidatesTokens: 2,
      thoughtsTokens: 0,
      totalTokens: 4,
    });
    expect(result.tokenUsage).toEqual({
      promptTokens: 4002,
      candidatesTokens: 402,
      thoughtsTokens: 0,
      totalTokens: 4404,
    });
    expect(result.usage).toBe(result.tokenUsage);
    expect(result.trace[0].usage).toEqual({
      promptTokens: 4000,
      candidatesTokens: 400,
      thoughtsTokens: 0,
      totalTokens: 4400,
    });
    const toolMessage = seen.at(-1).find((row) => row.role === "tool");
    expect(toolMessage.content).toContain("조회되지 않았습니다.");
    expect(toolMessage.content).not.toContain("4400");
    expect(toolMessage.content).not.toContain("promptTokens");
  });

  test("disabled hints follow the runner and the flag, including an academy admin", async () => {
    const capture = async (mode, academy) => {
      let system = "";
      let names = [];
      await runAlterAgent({
        ctx: {
          academy,
          user: { auth: "admin" },
          registration: { role: "teacher" },
          triggerEvents: mode === "event" ? [] : undefined,
        },
        input: { message: "날씨와 차트를 만들어 줘" },
        mode,
        provider: {
          async generate(turn) {
            system = turn.systemInstruction || "";
            names = (turn.tools || []).map((tool) => tool.name);
            return { text: "확인했습니다.", toolCalls: [], usage: usage(1) };
          },
        },
      });
      return { system, names };
    };

    for (const mode of ["chat", "schedule", "event"]) {
      const off = await capture(mode, { webSearchEnabled: false, imageGenEnabled: false });
      expect(off.system).toContain("웹 검색은 꺼져 있습니다.");
      expect(off.system).toContain("이미지 생성은 꺼져 있습니다.");
      expect(off.system).not.toContain("예약과 이벤트에서는 이미지를 만들지 않습니다.");
      expect(off.system).not.toContain("web_search를 호출");
      expect(off.system).not.toContain("generate_image를 호출");
      expect(off.names).not.toContain("web_search");
      expect(off.names).not.toContain("generate_image");
    }

    for (const mode of ["schedule", "event"]) {
      const blocked = await capture(mode, { webSearchEnabled: true, imageGenEnabled: true });
      expect(blocked.system).not.toContain("웹 검색은 꺼져 있습니다.");
      expect(blocked.system).toContain("예약과 이벤트에서는 이미지를 만들지 않습니다.");
      expect(blocked.system).not.toContain("generate_image를 호출");
      expect(blocked.names).not.toContain("generate_image");
      if (mode === "schedule") {
        expect(blocked.system).toContain("web_search를 호출");
        expect(blocked.names).toContain("web_search");
      } else {
        // 이벤트 예약은 다른 사람이 보낸 글을 읽으므로 웹 검색을 주지 않는다.
        expect(blocked.system).toContain("이벤트 예약에서는 웹 검색을 쓰지 않습니다.");
        expect(blocked.system).not.toContain("web_search를 호출");
        expect(blocked.names).not.toContain("web_search");
      }
    }

    const chatOn = await capture("chat", { webSearchEnabled: true, imageGenEnabled: true });
    expect(chatOn.system).not.toContain("웹 검색은 꺼져 있습니다.");
    expect(chatOn.system).toContain("web_search를 호출");
    expect(chatOn.system).toContain("use_skill");
    expect(chatOn.system).not.toContain("generate_image를 호출");
    expect(chatOn.names).toEqual(expect.arrayContaining(["web_search", "use_skill"]));
    expect(chatOn.names).not.toContain("generate_image");
  });

  test("a skill tool list does not inherit chat capability hints", async () => {
    const tools = toolsForSkill(getSkill("school-search"), {
      webSearchEnabled: true,
      imageGenEnabled: true,
    });
    expect(tools.map((tool) => tool.name)).toEqual(["search_school_data"]);
    let system = "";
    await runAlterAgent({
      ctx: { academy: { webSearchEnabled: false, imageGenEnabled: false } },
      input: { message: "school-search 날씨" },
      tools,
      provider: {
        async generate(turn) {
          system = turn.systemInstruction || "";
          return { text: "확인했습니다.", toolCalls: [], usage: usage(1) };
        },
      },
    });
    expect(system).not.toContain("웹 검색은 꺼져 있습니다.");
    expect(system).not.toContain("web_search");
  });

  test("a fake oversized search stays a short tool error and records the tokens", async () => {
    const key = "sk-test-secret-value";
    const phone = "010-1234-5678";
    const blob = "X".repeat(40000);
    let requestBody = null;
    let toolPayload = "";
    const lines = [];
    const spy = jest.spyOn(logger, "info").mockImplementation((msg) => {
      lines.push(String(msg));
    });
    const tool = createAgentTools({ webSearchEnabled: true }).find((item) => item.name === "web_search");
    let asked = false;
    try {
      const result = await runAlterAgent({
        ctx: {
          academy: {
            webSearchEnabled: true,
            aiProvider: "openai",
            aiApiKey: key,
            aiModel: "gpt-5.6-luna",
          },
          user: { auth: "member" },
          registration: { role: "teacher" },
          fetchWeb: async (_url, init) => {
            requestBody = JSON.parse(init.body);
            return {
              ok: true,
              status: 200,
              text: async () =>
                JSON.stringify({
                  status: "incomplete",
                  output: [{ type: "reasoning", summary: [{ text: blob }] }],
                  usage: { input_tokens: 28000, output_tokens: 800, total_tokens: 28800 },
                }),
            };
          },
        },
        input: { message: "날씨" },
        mode: "chat",
        tools: [tool],
        provider: {
          async generate({ messages, forceFinal }) {
            if (!forceFinal && !asked) {
              asked = true;
              return {
                text: "",
                toolCalls: [{ name: "web_search", arguments: { query: `${phone} 오늘 날씨` } }],
                usage: usage(1),
              };
            }
            const row = messages.find((item) => item.role === "tool");
            toolPayload = String(row?.content || "");
            return { text: "출처를 가져오지 못했습니다.", toolCalls: [], usage: usage(1) };
          },
        },
      });
      expect(requestBody.reasoning).toEqual({ effort: "low" });
      expect(requestBody.max_output_tokens).toBe(WEB_SEARCH_MAX_OUTPUT);
      expect(requestBody.tools[0].search_context_size).toBe("low");
      expect(JSON.stringify(requestBody).length).toBeLessThan(500);
      expect(requestBody.input).toContain("오늘 날씨");
      expect(requestBody.input).not.toContain(phone);
      expect(toolPayload.length).toBeLessThan(800);
      expect(toolPayload).toContain("중단되어");
      expect(toolPayload).not.toContain(blob.slice(0, 80));
      expect(toolPayload).not.toContain(key);
      expect(toolPayload).not.toContain(phone);
      expect(toolPayload).not.toContain("28800");
      expect(result.tokenUsage.totalTokens).toBe(28804);
      expect(result.trace[0].audits).toEqual([{ name: "web_search", query: "오늘 날씨" }]);
      expect(JSON.stringify(result.trace)).not.toContain(phone);
      expect(JSON.stringify(result.trace)).not.toContain(key);
      expect(lines.join("\n")).toContain("alter web_search audit (");
      expect(lines.join("\n")).not.toContain("오늘 날씨");
      expect(lines.join("\n")).not.toContain(phone);
    } finally {
      spy.mockRestore();
    }
  });

  test("a search that cites nothing still attaches its source list", async () => {
    let toolPayload = "";
    const tool = createAgentTools({ webSearchEnabled: true }).find((item) => item.name === "web_search");
    let asked = false;
    const result = await runAlterAgent({
      ctx: {
        academy: {
          webSearchEnabled: true,
          aiProvider: "openai",
          aiApiKey: "sk-test-secret-value",
          aiModel: "gpt-4o-mini",
        },
        user: { auth: "member" },
        registration: { role: "teacher" },
        fetchWeb: async () => ({
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              status: "completed",
              output: [
                {
                  type: "web_search_call",
                  status: "completed",
                  action: {
                    type: "search",
                    sources: [
                      { type: "url", url: "https://random.org/weather" },
                      { type: "url", url: "https://randombasis.com/guide" },
                    ],
                  },
                },
                {
                  type: "message",
                  content: [{ type: "output_text", text: "검색 결과가 없습니다.", annotations: [] }],
                },
              ],
              usage: { input_tokens: 100, output_tokens: 20, total_tokens: 120 },
            }),
        }),
      },
      input: { message: "오늘 공공 날씨를 웹에서 찾아 출처와 함께 알려 줘" },
      mode: "chat",
      tools: [tool],
      provider: {
        async generate({ messages, forceFinal }) {
          if (!forceFinal && !asked) {
            asked = true;
            return {
              text: "",
              toolCalls: [{ name: "web_search", arguments: { query: "오늘 공공 날씨" } }],
              usage: usage(1),
            };
          }
          const row = messages.find((item) => item.role === "tool");
          toolPayload = String(row?.content || "");
          return {
            text: "오늘의 공공 날씨에 대한 검색 결과가 없습니다",
            toolCalls: [],
            usage: usage(1),
          };
        },
      },
    });
    expect(toolPayload).toContain("https://random.org/weather");
    expect(toolPayload).toContain("https://randombasis.com/guide");
    expect(toolPayload).toContain("검색 결과:");
    expect(result.links.map((link) => link.path)).toEqual([
      "https://random.org/weather",
      "https://randombasis.com/guide",
    ]);
    expect(result.text).toContain("출처는 답 아래에 있습니다.");
    expect(result.tokenUsage.totalTokens).toBe(124);
  });

  test("an image provider refusal names the status without the key or the prompt", async () => {
    const key = "sk-test-secret-value";
    const phone = "010-1234-5678";
    let calls = 0;
    let toolPayload = "";
    const lines = [];
    const spy = jest.spyOn(logger, "error").mockImplementation((msg) => {
      lines.push(String(msg));
    });
    const tool = createAgentTools({ imageGenEnabled: true }).find((item) => item.name === "generate_image");
    let asked = false;
    try {
      const result = await runAlterAgent({
        ctx: {
          academy: { imageGenEnabled: true, aiProvider: "openai", aiApiKey: key, aiModel: "gpt-5.6-luna" },
          user: { auth: "member" },
          registration: { role: "teacher" },
          fetchImage: async () => {
            calls += 1;
            return {
              ok: false,
              status: 403,
              text: async () =>
                JSON.stringify({
                  error: {
                    message: `gpt-image-1 denied for ${key}. ${phone}`,
                    type: "invalid_request_error",
                    code: "model_not_found",
                  },
                }),
            };
          },
        },
        input: { message: "간단한 막대 차트 그림을 만들어 줘" },
        mode: "chat",
        tools: [tool],
        provider: {
          async generate({ messages, forceFinal }) {
            if (!forceFinal && !asked) {
              asked = true;
              return {
                text: "",
                toolCalls: [{ name: "generate_image", arguments: { prompt: `막대 차트 ${phone}` } }],
                usage: usage(1),
              };
            }
            const row = messages.find((item) => item.role === "tool");
            toolPayload = String(row?.content || "");
            return { text: "막대 차트 이미지 생성에 실패했습니다.", toolCalls: [], usage: usage(1) };
          },
        },
      });
      // 모델이 없다는 답이면 다음 이미지 모델로 한 번 더 부른다. 둘 다 거절되면 그대로 알린다.
      expect(calls).toBe(2);
      expect(toolPayload).toContain("등록된 그림 AI 키로는 이미지를 만들지 못했습니다");
      expect(toolPayload).toContain("model_not_found");
      expect(toolPayload).toContain("403");
      expect(toolPayload).not.toContain(key);
      expect(toolPayload).not.toContain(phone);
      expect(result.trace[0].diagnostics).toEqual([
        { name: "generate_image", error: "PROVIDER_ERROR", providerCode: "model_not_found", status: 403 },
      ]);
      expect(lines.join("\n")).toContain("alter generate_image PROVIDER_ERROR 403 model_not_found");
      expect(lines.join("\n")).not.toContain(key);
      expect(lines.join("\n")).not.toContain(phone);
      expect(result.images).toEqual([]);
    } finally {
      spy.mockRestore();
    }
  });

  test("a local file bucket reports storage, not image generation, after one provider call", async () => {
    const key = "sk-test-secret-value";
    const phone = "010-1234-5678";
    const previousBucket = process.env.s3_bucket2;
    process.env.s3_bucket2 = "test-bucket-2";
    let calls = 0;
    let toolPayload = "";
    const lines = [];
    const spy = jest.spyOn(logger, "error").mockImplementation((msg) => {
      lines.push(String(msg));
    });
    const tool = createAgentTools({ imageGenEnabled: true }).find((item) => item.name === "generate_image");
    let asked = false;
    try {
      const result = await runAlterAgent({
        ctx: {
          academy: { imageGenEnabled: true, aiProvider: "openai", aiApiKey: key, aiModel: "gpt-5.6-luna" },
          user: { auth: "member" },
          registration: { role: "teacher" },
          fetchImage: async () => {
            calls += 1;
            return {
              ok: true,
              status: 200,
              text: async () =>
                JSON.stringify({
                  data: [{ b64_json: Buffer.from("png-bytes").toString("base64") }],
                  usage: { input_tokens: 20, output_tokens: 274, total_tokens: 294 },
                }),
            };
          },
        },
        input: { message: `간단한 막대 차트 ${phone}` },
        mode: "chat",
        tools: [tool],
        provider: {
          async generate({ messages, forceFinal }) {
            if (!forceFinal && !asked) {
              asked = true;
              return {
                text: "",
                toolCalls: [{ name: "generate_image", arguments: { prompt: `막대 차트 ${phone}` } }],
                usage: usage(1),
              };
            }
            const row = messages.find((item) => item.role === "tool");
            toolPayload = String(row?.content || "");
            return { text: "이미지를 만들었지만 저장할 파일 버킷이 없습니다.", toolCalls: [], usage: usage(1) };
          },
        },
      });
      expect(calls).toBe(1);
      expect(toolPayload).toContain("저장할 파일 버킷이 없습니다");
      expect(toolPayload).toContain("local_bucket");
      expect(toolPayload).not.toContain("이미지 생성에 실패했습니다");
      expect(toolPayload).not.toContain(key);
      expect(toolPayload).not.toContain(phone);
      expect(result.trace[0].diagnostics).toEqual([
        { name: "generate_image", error: "STORAGE_ERROR", providerCode: "local_bucket" },
      ]);
      expect(lines.join("\n")).toContain("alter generate_image STORAGE_ERROR local_bucket");
      expect(result.images).toEqual([]);
      expect(result.tokenUsage.totalTokens).toBe(298);
    } finally {
      process.env.s3_bucket2 = previousBucket;
      spy.mockRestore();
    }
  });

  test("a configured http file endpoint keeps the signed image on the answer", async () => {
    const previous = process.env.s3_endpoint2;
    process.env.s3_endpoint2 = "http://127.0.0.1:9000";
    const url = "http://127.0.0.1:9000/local-bucket/eval/chart.png?X-Amz-Signature=abc";
    const tool = createAgentTools({ imageGenEnabled: true }).find((item) => item.name === "generate_image");
    let asked = false;
    try {
      const kept = await runAlterAgent({
        ctx: {
          academy: { imageGenEnabled: true, aiProvider: "openai", aiApiKey: "sk-test", aiModel: "gpt-5.6-luna" },
          user: { auth: "member" },
          registration: { role: "teacher" },
          generateImage: async () => ({
            ok: true,
            url,
            key: "eval/chart.png",
            alt: "생성된 차트",
            mimeType: "image/png",
          }),
        },
        input: { message: "간단한 막대 차트 그림을 만들어 줘" },
        mode: "chat",
        tools: [tool],
        provider: {
          async generate({ forceFinal }) {
            if (!forceFinal && !asked) {
              asked = true;
              return {
                text: "",
                toolCalls: [{ name: "generate_image", arguments: { prompt: "막대 차트" } }],
                usage: usage(1),
              };
            }
            return { text: "막대 차트를 만들었습니다.", toolCalls: [], usage: usage(1) };
          },
        },
      });
      expect(kept.images[0].url).toBe(url);
      expect(kept.images[0].name).toBe(kept.images[0].alt); // 다시 연 대화에서도 그림 이름이 남는다
      expect(kept.text).toContain(url);
      delete process.env.s3_endpoint2;
      asked = false;
      const dropped = await runAlterAgent({
        ctx: {
          academy: { imageGenEnabled: true, aiProvider: "openai", aiApiKey: "sk-test", aiModel: "gpt-5.6-luna" },
          user: { auth: "member" },
          registration: { role: "teacher" },
          generateImage: async () => ({ ok: true, url, alt: "생성된 차트", mimeType: "image/png" }),
        },
        input: { message: "간단한 막대 차트 그림을 만들어 줘" },
        mode: "chat",
        tools: [tool],
        provider: {
          async generate({ forceFinal }) {
            if (!forceFinal && !asked) {
              asked = true;
              return {
                text: "",
                toolCalls: [{ name: "generate_image", arguments: { prompt: "막대 차트" } }],
                usage: usage(1),
              };
            }
            return { text: "저장하지 못했습니다.", toolCalls: [], usage: usage(1) };
          },
        },
      });
      expect(dropped.images).toEqual([]);
      expect(dropped.text).not.toContain("127.0.0.1");
    } finally {
      if (previous == null) delete process.env.s3_endpoint2;
      else process.env.s3_endpoint2 = previous;
    }
  });

  test("the scripted demo shows the off note, a source link, and an image url", async () => {
    let fetched = false;
    const fetchImpl = async () => {
      fetched = true;
      throw new Error("network");
    };
    const provider = { id: "openai", apiKey: "scripted-local-dev", model: "gpt-4o-mini" };
    const ctx = {
      academy: {
        aiProvider: "openai",
        aiApiKey: "scripted-local-dev",
        aiModel: "gpt-4o-mini",
        webSearchEnabled: false,
        imageGenEnabled: false,
      },
      registration: { role: "teacher" },
      user: { _id: "teacher", userId: "teacher1", userName: "김교사", auth: "member" },
      fetchWeb: fetchImpl,
      fetchImage: fetchImpl,
    };

    const off = await runAlterAgent({
      ctx,
      input: { message: "오늘 서울 날씨를 웹에서 찾아 줘" },
      mode: "chat",
      provider,
    });
    expect(off.text).toContain("웹 검색은 꺼져 있습니다.");
    expect(off.text).toContain("AI 설정");
    expect(off.toolNames).not.toContain("web_search");

    const cited = await runAlterAgent({
      ctx: { ...ctx, academy: { ...ctx.academy, webSearchEnabled: true } },
      input: { message: "오늘 공공 날씨를 웹에서 찾아 줘" },
      mode: "chat",
      provider,
    });
    expect(cited.toolNames).toContain("web_search");
    expect(cited.links).toEqual([
      expect.objectContaining({ kind: "web", path: "https://example.com/weather" }),
    ]);
    expect(cited.text).toContain("공공 날씨 안내");
    expect(cited.text).toContain("출처는 답 아래에 있습니다.");
    expect(cited.text).not.toContain("https://example.com/weather");

    const picture = await runAlterAgent({
      ctx: { ...ctx, academy: { ...ctx.academy, imageGenEnabled: true } },
      input: { message: "간단한 막대 차트 그림을 만들어 줘" },
      mode: "chat",
      provider,
    });
    expect(picture.toolNames).not.toContain("generate_image");
    expect(picture.text).toContain("이미지 생성은 꺼져 있습니다");

    const blocked = await runAlterAgent({
      ctx: {
        ...ctx,
        academy: { ...ctx.academy, imageGenEnabled: true },
        triggerEvents: [],
      },
      input: { message: "막대 차트 그림을 만들어 줘" },
      mode: "event",
      provider,
    });
    expect(blocked.toolNames).not.toContain("generate_image");
    expect(blocked.text).toContain("예약과 이벤트에서는 이미지를 만들지 않습니다.");
    expect(fetched).toBe(false);
  });
});

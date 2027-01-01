import { resolveSkillMeta } from "../../core/skillMeta.js";
import { ALTER_SAFETY_ETHICS } from "../../core/studentSafety.js";
import { getCapability, listCapabilities } from "../../skills/catalog.js";
import { createAgentTools } from "../../tools/registry.js";
import { runAlterAgent } from "../../agent/runAlterAgent.js";
import { runChatAgent } from "../../runners/chat/run.js";
import {
  actorFromAlterCtx,
  buildSkillGate,
  directMessageUsable,
  evaluateSkillAccess,
} from "../skillGate.js";

const usage = (n) => ({
  promptTokens: n,
  candidatesTokens: n,
  thoughtsTokens: 0,
  totalTokens: n * 2,
});

const teacherCtx = {
  user: { _id: "t1", auth: "member", userName: "김교사" },
  registration: { role: "teacher" },
  academy: { aiEnabled: true, aiProvider: "openai", aiApiKey: "test-key", aiModel: "gpt-4o-mini" },
  season: { _id: "season1" },
  school: { _id: "school1" },
};

describe("skill gate", () => {
  test("a manager grade counts only at the school the account manages", () => {
    const at = (isSchoolManager) =>
      actorFromAlterCtx({ user: { auth: "manager" }, registration: { role: "teacher" }, isSchoolManager });
    expect(at(true).role).toBe("manager");
    expect(at(false).role).toBe("teacher");
  });

  test("flags block the owner before the role check", () => {
    const image = getCapability("generate_image");
    const owner = actorFromAlterCtx({ user: { auth: "owner" }, registration: { role: "teacher" } });
    const denied = evaluateSkillAccess({
      actor: owner,
      flags: { imageGenEnabled: false, webSearchEnabled: false },
      capability: image,
      phase: "execute",
    });
    expect(denied.decision).toBe("deny");
    expect(denied.reasonCode).toBe("FLAG_OFF");
    expect(denied.nextAction).toBe("enable_flag");
    expect(denied.userMessage).toContain("이미지 생성");
    expect(denied.userMessage).toContain("아카데미 관리자가 「플랜」에서 켤 수 있습니다.");

    const allowed = evaluateSkillAccess({
      actor: owner,
      flags: { imageGenEnabled: true },
      capability: image,
      phase: "list",
    });
    expect(allowed.decision).toBe("allow");
  });

  test("a role refusal names who may use the feature, with the right particle", () => {
    const teacher = actorFromAlterCtx({ user: { auth: "member" }, registration: { role: "teacher" } });
    const refuse = (capability) =>
      evaluateSkillAccess({ actor: teacher, flags: {}, capability, phase: "execute" });
    const form = refuse(getCapability("form-draft"));
    expect(form.reasonCode).toBe("ROLE_DENIED");
    expect(form.userMessage).toMatch(/[은는] 학원 소유자·관리자·매니저만 사용할 수 있습니다\.$/);
    expect(form.userMessage).not.toContain("허용된 역할");
    // 받침이 없는 이름에는 "는", 있는 이름에는 "은"을 쓴다.
    const noBatchim = refuse({ id: "x", title: "평가", kind: "read", requiredRoles: ["owner"] });
    expect(noBatchim.userMessage).toBe("평가는 학원 소유자만 사용할 수 있습니다.");
    const withBatchim = refuse({ id: "y", title: "양식", kind: "read", requiredRoles: ["admin", "manager"] });
    expect(withBatchim.userMessage).toBe("양식은 관리자·매니저만 사용할 수 있습니다.");
  });

  test("a student is denied new and draft skills and still allowed the screen tool", () => {
    const student = actorFromAlterCtx({
      user: { auth: "student" },
      registration: { role: "student" },
    });
    for (const id of ["form-draft", "web_search", "generate_image", "school-search"]) {
      const decision = evaluateSkillAccess({
        actor: student,
        flags: { webSearchEnabled: true, imageGenEnabled: true },
        capability: getCapability(id),
      });
      expect(decision.reasonCode).toBe("STUDENT_DENIED");
    }
    const screen = evaluateSkillAccess({
      actor: student,
      flags: {},
      capability: getCapability("get_current_screen"),
    });
    expect(screen.decision).toBe("allow");
  });

  test("a chip keeps only that skill's tools", () => {
    const teacher = actorFromAlterCtx(teacherCtx);
    const outside = evaluateSkillAccess({
      actor: teacher,
      flags: { webSearchEnabled: true },
      chip: { id: "fixture-brief", title: "픽스처 브리핑", allowedTools: ["get_my_todos"] },
      capability: getCapability("web_search"),
    });
    expect(outside.reasonCode).toBe("CHIP_SCOPE");
    expect(outside.userMessage).toContain("픽스처 브리핑");
    expect(outside.userMessage).not.toContain("web_search");
    const inside = evaluateSkillAccess({
      actor: teacher,
      flags: {},
      chip: { id: "fixture-brief", title: "픽스처 브리핑", allowedTools: ["get_my_todos"] },
      capability: getCapability("get_my_todos"),
    });
    expect(inside.decision).toBe("allow");
  });

  test("draft confirmation is before apply, and a high-cost draft asks twice", () => {
    expect(getCapability("form-draft").confirmation).toBe("before_apply");
    expect(getCapability("form-draft").channel).toBe("dispatch");
    expect(getCapability("generate_image").confirmation).toBe("both");
    expect(getCapability("generate_image").intendedChannel).toBe("dispatch");
    const pending = evaluateSkillAccess({
      actor: actorFromAlterCtx({ user: { auth: "admin" } }),
      flags: {},
      capability: getCapability("form-draft"),
      phase: "execute",
    });
    expect(pending.decision).toBe("needs_confirmation");
    expect(pending.stage).toBe("before_apply");
  });

  test("write confirmation cannot be weaker than both", () => {
    expect(() => resolveSkillMeta({ id: "save-note", kind: "write", confirmation: "none" })).toThrow(
      /both/
    );
  });

  test("every new dispatch skill stays closed to students", () => {
    const dispatch = listCapabilities().filter((item) => item.source === "dispatch");
    expect(dispatch.length).toBeGreaterThan(0);
    expect(dispatch.every((item) => item.studentAllowed === false)).toBe(true);
    expect(dispatch.every((item) => item.channel === "dispatch")).toBe(true);
  });

  test("live chat drops a tool outside the named skill", async () => {
    const offered = [];
    const result = await runChatAgent({
      academyId: "eval",
      ...teacherCtx,
      message: "fixture-brief 로 일정을 만들고 할 일도 봐 줘",
      generate: async ({ tools, forceFinal }) => {
        offered.push((tools || []).map((tool) => tool.name));
        if (!forceFinal) {
          return {
            text: "",
            toolCalls: [{ name: "manage_schedule", arguments: { action: "list" } }],
            usage: usage(1),
          };
        }
        return { text: "허용된 도구만 실행했습니다.", toolCalls: [], usage: usage(1) };
      },
    });
    expect(offered.every((names) => names.join() === "get_my_todos")).toBe(true);
    expect(result.toolNames).not.toContain("manage_schedule");
  });

  test("the execution gate blocks a flagged tool that was forced onto the list", async () => {
    let ran = false;
    const web = createAgentTools({ webSearchEnabled: true }).find((tool) => tool.name === "web_search");
    const wrapped = {
      ...web,
      async execute() {
        ran = true;
        return { summary: "검색함" };
      },
    };
    const result = await runAlterAgent({
      ctx: {
        ...teacherCtx,
        user: { _id: "owner", auth: "owner" },
        academy: { ...teacherCtx.academy, webSearchEnabled: false },
      },
      input: { message: "웹에서 찾아 줘" },
      mode: "chat",
      tools: [wrapped],
      skillGate: {
        actor: actorFromAlterCtx({ user: { auth: "owner" }, registration: { role: "teacher" } }),
        flags: { webSearchEnabled: false },
        chip: null,
      },
      provider: {
        async generate({ forceFinal }) {
          if (!forceFinal) {
            return {
              text: "",
              toolCalls: [{ name: "web_search", arguments: { query: "날씨" } }],
              usage: usage(1),
            };
          }
          return { text: "웹 검색은 꺼져 있습니다.", toolCalls: [], usage: usage(1) };
        },
      },
    });
    expect(ran).toBe(false);
    expect(result.toolNames).not.toContain("web_search");
  });

  test("1:1 messages need the academy switch, even for the owner, and never open to students", () => {
    const dm = resolveSkillMeta(createAgentTools({ alterDmEnabled: true }).find((tool) => tool.name === "send_direct_message").meta);
    // 꺼진 학원의 도구 목록에는 아예 없다.
    expect(createAgentTools({}).some((tool) => tool.name === "send_direct_message")).toBe(false);
    const owner = actorFromAlterCtx({ user: { auth: "owner" }, registration: { role: "teacher" } });
    const teacher = actorFromAlterCtx({ user: { auth: "member" }, registration: { role: "teacher" } });
    const student = actorFromAlterCtx({ user: { auth: "member" }, registration: { role: "student" } });
    const off = evaluateSkillAccess({ actor: owner, flags: {}, capability: dm });
    expect(off).toMatchObject({ decision: "deny", reasonCode: "FLAG_OFF" });
    expect(off.userMessage).toContain("Alter 1:1 메시지");
    expect(evaluateSkillAccess({ actor: teacher, flags: { alterDmEnabled: true }, capability: dm }).decision).toBe("allow");
    expect(
      evaluateSkillAccess({
        actor: student,
        flags: { alterDmEnabled: true, alterStudentModeEnabled: true },
        capability: dm,
      }).decision
    ).toBe("deny");
    expect(buildSkillGate({ ...teacherCtx, academy: { alterDmEnabled: true, chatEnabled: true } }).flags.alterDmEnabled).toBe(true);
  });

  test("1:1 messages follow the same chat switches as the chat screen", () => {
    const on = { alterDmEnabled: true, chatEnabled: true };
    expect(directMessageUsable(on)).toBe(true);
    expect(directMessageUsable(on, { chatEnabled: true })).toBe(true);
    // 학원 채팅이 꺼져 있으면 Alter 메시지 스위치가 켜져 있어도 보내지 않는다.
    expect(directMessageUsable({ alterDmEnabled: true, chatEnabled: false })).toBe(false);
    // 학교가 채팅을 끄면 그 학교에서는 보내지 않는다.
    expect(directMessageUsable(on, { chatEnabled: false })).toBe(false);
    // Shift 요금제가 꺼진 학원도 채팅 화면처럼 막는다.
    expect(directMessageUsable({ ...on, plans: { alt: { enabled: true }, shift: { enabled: false } } })).toBe(false);
    expect(buildSkillGate({ ...teacherCtx, academy: on, school: { chatEnabled: false } }).flags.alterDmEnabled).toBe(false);
  });

  describe("past season", () => {
    test("a closed season keeps reads and drops every write tool and adds the guideline", async () => {
      const gate = buildSkillGate({ ...teacherCtx, season: { _id: "old", isActivated: false } });
      expect(gate.flags.seasonActive).toBe(false);
      const write = resolveSkillMeta(createAgentTools({}).find((tool) => tool.name === "create_calendar_event").meta);
      const read = resolveSkillMeta(createAgentTools({}).find((tool) => tool.name === "get_my_calendar").meta);
      const denied = evaluateSkillAccess({ actor: gate.actor, flags: gate.flags, capability: write });
      expect(denied).toMatchObject({ decision: "deny", reasonCode: "SEASON_READ_ONLY" });
      expect(evaluateSkillAccess({ actor: gate.actor, flags: gate.flags, capability: read }).decision).toBe("allow");
      // 학기 정보가 없거나 열린 학기면 막지 않는다.
      expect(buildSkillGate(teacherCtx).flags.seasonActive).toBe(true);

      let names = [];
      let system = "";
      await runAlterAgent({
        ctx: { ...teacherCtx, season: { _id: "old", isActivated: false } },
        input: { message: "내일 회의 일정 넣어 줘", memory: "" },
        mode: "chat",
        skillGate: gate,
        provider: {
          async generate({ tools, systemInstruction }) {
            names = (tools || []).map((tool) => tool.name);
            system = systemInstruction || "";
            return { text: "알겠습니다.", toolCalls: [], usage: usage(1) };
          },
        },
      });
      expect(names).toContain("get_my_calendar");
      for (const name of ["create_calendar_event", "create_reminder", "remember", "update_my_calendar_event", "delete_my_calendar_event"]) {
        expect(names).not.toContain(name);
      }
      expect(system).toContain("활성화되지 않은 학기");
    });
  });

  describe("student mode", () => {
    const studentActor = actorFromAlterCtx({ user: { auth: "member" }, registration: { role: "student" } });
    const studentCtx = {
      ...teacherCtx,
      user: { _id: "s1", auth: "member", userName: "이학생" },
      registration: { role: "student" },
    };
    const offered = async (flags) => {
      let seenTools = [];
      let seenSystem = "";
      await runAlterAgent({
        ctx: { ...studentCtx, academy: { ...teacherCtx.academy, ...flags } },
        // 일정을 시키는 말: 묻기만 하는 말에는 일정 쓰기 도구를 싣지 않는다(routing/routeTurn.js askedOnly).
        input: { message: "내일 3시에 내 일정 하나 잡아 줘", memory: "" },
        mode: "chat",
        skillGate: { actor: studentActor, flags, chip: null },
        provider: {
          async generate({ tools, systemInstruction }) {
            seenTools = (tools || []).map((tool) => tool.name);
            seenSystem = systemInstruction || "";
            return { text: "알겠습니다.", toolCalls: [], usage: usage(1) };
          },
        },
      });
      return { names: seenTools, system: seenSystem };
    };

    test("a student's own calendar writes need the academy switch", () => {
      const write = resolveSkillMeta(createAgentTools({}).find((tool) => tool.name === "create_calendar_event").meta);
      expect(evaluateSkillAccess({ actor: studentActor, flags: {}, capability: write }).decision).toBe("deny");
      expect(
        evaluateSkillAccess({ actor: studentActor, flags: { alterStudentModeEnabled: true }, capability: write }).decision
      ).toBe("allow");
      const remember = resolveSkillMeta(createAgentTools({}).find((tool) => tool.name === "remember").meta);
      expect(
        evaluateSkillAccess({ actor: studentActor, flags: { alterStudentModeEnabled: true }, capability: remember })
          .decision
      ).toBe("deny");
    });

    test("students see only self-scoped tools and the student guideline", async () => {
      const { names, system } = await offered({ alterStudentModeEnabled: true });
      expect(names.sort()).toEqual(
        [
          "ask_user",
          "change_setting",
          "create_calendar_event",
          "create_reminder",
          "delete_my_calendar_event",
          "find_settings",
          "get_current_screen",
          "get_my_calendar",
          "manage_reminder",
          // 놓친 갈래를 여는 도구(#872). 학생이 그 갈래를 말했을 때 받는 도구만 더한다(agent/turnTools.js).
          "open_work",
          "run_code",
          "search_product_guide",
          "update_my_calendar_event",
        ].sort()
      );
      expect(system).toContain("학생 계정과 대화합니다");
      expect(system).toContain(ALTER_SAFETY_ETHICS); // 활동 챗봇과 같은 위기 안내
      const off = await offered({});
      expect(off.names).not.toContain("create_calendar_event");
      expect(off.names).not.toContain("get_my_todos");
    });
  });
});

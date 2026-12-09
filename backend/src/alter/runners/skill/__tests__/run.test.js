import { runSkillAgent } from "../run.js";
import { runChatAgent } from "../../chat/run.js";
import { chipSkillId } from "../../../skills/registry.js";

const usage = (n) => ({
  promptTokens: n,
  candidatesTokens: n,
  thoughtsTokens: 0,
  totalTokens: n * 2,
});

const teacher = {
  academyId: "eval",
  user: { _id: "u1", userId: "teacher1", userName: "김교사" },
  academy: { aiProvider: "openai", aiApiKey: "test-key", aiModel: "gpt-4o-mini", aiEnabled: true },
  season: { _id: "season1" },
  school: { _id: "school1" },
  registration: { role: "teacher" },
  message: "fixture-brief 로 이번 주 할 일을 확인해 줘",
};

describe("runSkillAgent", () => {
  test("offers only the skill tools and keeps the agent step cap", async () => {
    const offered = [];
    let sawProcedure = false;
    const result = await runSkillAgent({
      ...teacher,
      limits: { maxToolSteps: 1 },
      generate: async ({ tools, forceFinal, systemInstruction }) => {
        offered.push((tools || []).map((tool) => tool.name));
        if (String(systemInstruction || "").includes("get_my_todos만")) sawProcedure = true;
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
    expect(offered.length).toBeGreaterThan(0);
    expect(offered.every((names) => names.join() === "get_my_todos")).toBe(true);
    expect(sawProcedure).toBe(true);
    expect(result.toolNames).not.toContain("manage_schedule");
    expect(result.toolSteps).toBe(1);
    expect(result.text).toBe("허용된 도구만 실행했습니다.");
  });

  test("a school-work skill gets its own step limit, says it in the prompt, and a tighter caller cap wins", async () => {
    const run = async (limits, mode) => {
      let calls = 0;
      let prompt = "";
      const result = await runSkillAgent({
        ...teacher,
        message: "class-review 로 수업을 점검해 줘",
        limits,
        mode,
        generate: async ({ forceFinal, systemInstruction }) => {
          prompt = String(systemInstruction || "");
          if (!forceFinal) {
            calls += 1;
            return {
              text: "",
              toolCalls: [{ name: "get_my_courses", arguments: {} }],
              usage: usage(1),
            };
          }
          return { text: "끝", toolCalls: [], usage: usage(1) };
        },
      });
      return { result, prompt, calls };
    };
    const raised = await run(undefined);
    expect(raised.result.toolSteps).toBe(5);
    expect(raised.prompt).toContain("도구는 최대 5번");
    const capped = await run({ maxToolSteps: 2 });
    expect(capped.result.toolSteps).toBe(2);
    expect(capped.prompt).toContain("도구는 최대 2번");
    // 예약 실행은 스킬이 있어도 기본 한도다.
    const scheduled = await run(undefined, "schedule");
    expect(scheduled.result.toolSteps).toBeLessThanOrEqual(3);
    expect(scheduled.prompt).toContain("도구는 최대 3번");
    // 어떤 호출도 스킬 상한을 넘지 못한다.
    const huge = await run({ maxToolSteps: 50 });
    expect(huge.result.toolSteps).toBe(5);
  });

  test("the fence prompt (Gemini and others) states the same step limit", async () => {
    const { renderFenceSystem } = await import("../../../../services/alterLlm.js");
    expect(renderFenceSystem({ tools: [], maxToolSteps: 5 })).toContain("도구는 최대 5번");
    expect(renderFenceSystem({ tools: [] })).toContain("도구는 최대 3번");
  });

  test("a chip skill id runs that skill in chat, even when the words look like a draft request", async () => {
    expect(chipSkillId("student-support")).toBe("student-support");
    expect(chipSkillId("school-search")).toBe("");
    expect(chipSkillId("archive-draft")).toBe("");
    const offered = [];
    const result = await runChatAgent({
      ...teacher,
      academy: { ...teacher.academy },
      skillId: "student-support",
      message: "가학생 기록 정리하고 지원 계획 작성해 줘",
      generate: async ({ tools }) => {
        offered.push((tools || []).map((tool) => tool.name).sort().join());
        return { text: "확인했습니다.", toolCalls: [], usage: usage(1) };
      },
    });
    expect(result.toolNames).not.toContain("use_skill");
    expect(offered[0]).toBe("get_course_evaluations,get_my_students,get_student_records");
  });

  test("a student cannot run the teacher skill", async () => {
    await expect(
      runSkillAgent({
        ...teacher,
        registration: { role: "student" },
        skillId: "fixture-brief",
        message: "확인해 줘",
        generate: async () => ({ text: "안 됨", toolCalls: [], usage: usage(1) }),
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });
});

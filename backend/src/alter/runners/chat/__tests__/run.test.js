import { runChatAgent } from "../run.js";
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

describe("runChatAgent with a screen chip skill", () => {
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

  test("a student cannot use a chip skill in chat", async () => {
    await expect(
      runChatAgent({
        ...teacher,
        registration: { role: "student" },
        skillId: "class-review",
        message: "수업 점검해 줘",
        generate: async () => ({ text: "안 됨", toolCalls: [], usage: usage(1) }),
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });

  test("a chip turn keeps the skill step cap in chat", async () => {
    let prompt = "";
    const result = await runChatAgent({
      ...teacher,
      skillId: "class-review",
      message: "이번 주 수업 점검해 줘",
      generate: async ({ forceFinal, systemInstruction }) => {
        prompt = String(systemInstruction || "");
        if (forceFinal) return { text: "끝", toolCalls: [], usage: usage(1) };
        return {
          text: "",
          toolCalls: [{ name: "get_my_courses", arguments: {} }],
          usage: usage(1),
        };
      },
    });
    expect(result.toolSteps).toBe(5);
    expect(prompt).toContain("도구는 최대 5번");
  });
});

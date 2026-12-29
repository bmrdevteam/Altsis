import { runAgentLoop } from "../../src/services/alterAgentProtocol.js";
import { offerCardNote, offerOf } from "../../src/alter/core/offerCard.js";

const serverCtx = {
  academyId: "ac-real",
  seasonId: "season-real",
  user: { _id: "user-real", userId: "admin1", auth: "teacher" },
  school: { _id: "school-real" },
  isSchoolManager: true,
};

const saveTool = (card) => ({
  name: "save_student_records",
  label: "학생 기록 저장",
  description: "학생 기록 저장",
  execute: async () => ({
    summary: "「메모」: 이 항목을 고칠 수 있는 사람이 없습니다.",
    error: "NO_PERMISSION_PATH",
    offer: { tool: "manage_record_form", text: "「메모」 관리자 권한을 「조회·수정」으로 여는 확인 카드를 바로 낼 수 있습니다(manage_record_form).", ...(card ? { card: true } : {}) },
  }),
});
const permissionTool = (ran) => ({
  name: "manage_record_form",
  label: "기록 양식 관리",
  description: "기록 양식 관리",
  execute: async () => {
    ran.push("manage_record_form");
    return { summary: "권한 카드", needsConfirmation: true };
  },
});

describe("카드로 내는 다음 할 일(#1149 30라운드)", () => {
  test("offerOf는 card 표시를 지킨다", () => {
    expect(offerOf({ tool: "x", text: "y", card: true })).toEqual({ tool: "x", text: "y", card: true });
    expect(offerOf({ tool: "x", text: "y" }).card).toBe(false);
    expect(offerCardNote({ tool: "manage_record_form", text: "열 수 있습니다." })).toContain("불러 카드를 내세요: manage_record_form");
  });

  test("말로 「열어 드릴까요?」만 묻고 끝나면 한 번 돌려보내 그 도구를 부르게 한다", async () => {
    const ran = [];
    const seen = [];
    let calls = 0;
    const result = await runAgentLoop({
      tools: [saveTool(true), permissionTool(ran)],
      serverCtx,
      userMessage: "30R 양식에 홍길동01 메모 '테스트' 저장해 줘",
      generate: async ({ messages, toolChoice }) => {
        calls += 1;
        seen.push({ last: messages[messages.length - 1]?.content || "", toolChoice });
        if (calls === 1) return { text: "", toolCalls: [{ name: "save_student_records", arguments: {} }] };
        if (calls === 2) return { text: "메모 칸에 저장할 권한이 없습니다. 수정 권한을 열어 드릴까요?" };
        if (calls === 3) return { text: "", toolCalls: [{ name: "manage_record_form", arguments: {} }] };
        return { text: "권한이 없어 저장하지 못했습니다. 카드를 누르면 관리자 권한이 조회·수정으로 열립니다." };
      },
    });
    expect(ran).toEqual(["manage_record_form"]);
    expect(seen[2].last).toContain("확인 카드로 묻습니다");
    expect(seen[2].toolChoice).not.toBe("none");
    expect(result.text).toContain("카드를 누르면");
  });

  test("card가 아닌 길은 예전처럼 말로 묻는 답을 그대로 둔다", async () => {
    const ran = [];
    let calls = 0;
    const result = await runAgentLoop({
      tools: [saveTool(false), permissionTool(ran)],
      serverCtx,
      userMessage: "메모 저장해 줘",
      generate: async () => {
        calls += 1;
        if (calls === 1) return { text: "", toolCalls: [{ name: "save_student_records", arguments: {} }] };
        return { text: "권한이 없습니다. 열어 드릴까요?" };
      },
    });
    expect(calls).toBe(2);
    expect(ran).toEqual([]);
    expect(result.text).toBe("권한이 없습니다. 열어 드릴까요?");
  });

  test("돌려보낸 뒤에도 말로만 답하면 한 번으로 끝낸다", async () => {
    let calls = 0;
    const result = await runAgentLoop({
      tools: [saveTool(true), permissionTool([])],
      serverCtx,
      userMessage: "메모 저장해 줘",
      generate: async () => {
        calls += 1;
        if (calls === 1) return { text: "", toolCalls: [{ name: "save_student_records", arguments: {} }] };
        return { text: "권한이 없습니다. 열어 드릴까요?" };
      },
    });
    expect(calls).toBe(3);
    expect(result.text).toBe("권한이 없습니다. 열어 드릴까요?");
  });
});

/**
 * 첨부·붙여 넣은 학생 표가 이번 턴의 사실과 저장 도구 입력으로 닿는가(2026-12-12 평가 표 한꺼번에 넣기).
 */
import { runAlterAgent } from "../runAlterAgent.js";

const capture = () => {
  const box = { seen: null };
  box.provider = {
    adapter: {
      id: "capture",
      capabilities: { nativeTools: true },
      generate: async (req) => {
        box.seen = req;
        return { text: "네", toolCalls: [] };
      },
    },
  };
  return box;
};

const toolNames = (req) => (req.tools || []).map((tool) => tool.name || tool.function?.name);

describe("이번 턴의 학생 표", () => {
  it("말에 평가 말이 없어도 첨부 표의 머리줄로 평가 저장 도구를 싣고, 표 사실을 이번 요청 안내에 준다", async () => {
    const box = capture();
    await runAlterAgent({
      ctx: { academyId: "none", user: { _id: "u1", userName: "김하늘" }, mode: "chat" },
      input: {
        message: "이거 2학년 과학에 넣어 줘",
        attachments: [{ kind: "text", name: "2반.csv", text: "번호,이름,성취도\n1,홍길동01,A\n2,홍길동02,B" }],
      },
      provider: box.provider,
    });
    expect(toolNames(box.seen)).toContain("save_course_evaluations");
    expect(box.seen.system).toMatch(/첨부 「2반\.csv」: 학생 2명, 넣을 수 있는 열 「성취도」\. [^\n]*fromTable: true/);
    expect(box.seen.system).not.toMatch(/홍길동01/);
  });

  it("학생 표가 없으면 표 사실을 싣지 않는다", async () => {
    const box = capture();
    await runAlterAgent({
      ctx: { academyId: "none", user: { _id: "u1", userName: "김하늘" }, mode: "chat" },
      input: { message: "오늘 회의는 3시, 장소는 과학실" },
      provider: box.provider,
    });
    expect(box.seen.system).not.toMatch(/fromTable/);
  });
});

import { runAlterAgent, userLabelFor } from "../runAlterAgent.js";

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

describe("사용자 줄과 이번 요청 안내", () => {
  it("교사·학생에 맞는 이름을 주고, 이름이 없으면 비운다", () => {
    expect(userLabelFor({ userName: "김하늘" })).toMatch(/^김하늘 선생님/);
    expect(userLabelFor({ userName: "이바다" }, "student")).toMatch(/^이바다 학생/);
    expect(userLabelFor({ userName: "박구름" }, "member")).toMatch(/^박구름 \(/);
    expect(userLabelFor({})).toBe("");
    expect(userLabelFor(undefined)).toBe("");
  });

  it("시스템 프롬프트의 지금 옆에 사용자 줄이 있고, 코드 안내는 학교 지침과 따로 놓인다", async () => {
    const box = capture();
    await runAlterAgent({
      ctx: { academyId: "none", user: { _id: "u1", userName: "김하늘" }, mode: "chat" },
      input: { message: "오늘 회의 내용 회의록으로 정리해 줘. 참석: 나, 박선생님", guidelines: "존댓말로 씁니다." },
      provider: box.provider,
    });
    const system = box.seen.system;
    expect(system).toMatch(/지금: [^\n]+\n사용자: 김하늘 선생님/);
    expect(system).toMatch(/이번 요청 안내[^\n]*\n[^]*회의록/);
    expect(system).toMatch(/학교 지침:\n존댓말로 씁니다\./);
    expect(system.split("학교 지침:\n")[1].split("\n\n")[0]).toBe("존댓말로 씁니다.");
  });
});

import { selfInDocNote } from "../runAlterAgent.js";

describe("문서 속 '나'", () => {
  it("문서를 쓰는 턴에서 '나'가 있으면 이름을 준다", () => {
    expect(selfInDocNote("참석 나, 선생님01", { userName: "김하늘" }, true)).toContain("김하늘 선생님");
    expect(selfInDocNote("담당: 내가 연락", { userName: "김하늘" }, true)).toContain("김하늘");
  });
  it("문서가 아니거나 '나'가 없거나 이름이 없으면 비운다", () => {
    expect(selfInDocNote("참석 나, 선생님01", { userName: "김하늘" }, false)).toBe("");
    expect(selfInDocNote("나무 심기 계획서 써 줘", { userName: "김하늘" }, true)).toBe("");
    expect(selfInDocNote("참석 나", {}, true)).toBe("");
  });
});

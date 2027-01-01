import { TAlterSkillId } from "contexts/alterContext";
import { buildHistoryForSkill, type HistoryMessageLike } from "./historyForSkill";
import type { TAlterSetup } from "./setupCard";

/** 옮기기 전 AlterPanel의 구현을 그대로 둔 비교 기준 */
const LEGACY_SKILL_LABEL: Record<TAlterSkillId, string> = {
  chat: "챗봇",
  "syllabus-draft": "수업",
  "evaluation-draft": "평가",
  "archive-draft": "기록",
  "document-draft": "문서",
  "document-review": "문서 점검",
  "form-response-draft": "응답",
  "activity-draft": "활동",
  "form-draft": "양식",
  "assessment-grade": "채점",
  search: "검색",
};
const legacyIsDraftPrepSkill = (skill: TAlterSkillId) =>
  skill === "syllabus-draft" ||
  skill === "evaluation-draft" ||
  skill === "archive-draft" ||
  skill === "document-draft" ||
  skill === "document-review" ||
  skill === "form-response-draft" ||
  skill === "activity-draft" ||
  skill === "form-draft" ||
  skill === "assessment-grade";
const legacyBuildHistoryForSkill = (
  msgs: HistoryMessageLike[],
  skill: TAlterSkillId
): Array<{ role: string; content: string }> => {
  const clip = (s: string, max: number) =>
    s.length <= max ? s : `${s.slice(0, Math.max(0, max - 1))}…`;
  const rows = msgs
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => {
      let content =
        m.content ||
        (m.attachments?.length
          ? m.attachments.map((a) => `[첨부: ${a.name}]`).join(" ")
          : "");
      const msgSkill = (m.skill || "chat") as TAlterSkillId;
      if (
        skill === "chat" &&
        m.role === "assistant" &&
        (m.draft ||
          m.review ||
          (msgSkill !== "chat" && legacyIsDraftPrepSkill(msgSkill)))
      ) {
        const label = LEGACY_SKILL_LABEL[msgSkill] || msgSkill;
        const brief = content ? clip(content, 200) : "";
        content = brief ? `[이전 ${label} 결과] ${brief}` : `[이전 ${label} 결과]`;
      }
      return { role: m.role, content, skill: msgSkill };
    });
  if (skill === "chat") {
    return rows.slice(-20).map(({ role, content }) => ({ role, content }));
  }
  const filtered = rows.filter(
    (m) => m.skill === skill || m.skill === "chat" || !m.skill
  );
  return filtered.slice(-8).map(({ role, content }) => ({ role, content }));
};

const SETUP: TAlterSetup = {
  skill: "evaluation-draft",
  prepKind: "evaluation",
  title: "평가 초안 설정제목",
  parts: ["항목 3", "학생 8 설정조각"],
  options: [{ key: "scope", label: "범위", value: "전체 설정값" }],
  guidelineIds: [],
};

type Msg = HistoryMessageLike & { setup?: TAlterSetup | null };

const conversation: Msg[] = [];
const skills = [
  "chat",
  "evaluation-draft",
  "search",
  "document-review",
  "archive-draft",
  undefined,
];
for (let i = 0; i < 30; i += 1) {
  const skill = skills[i % skills.length];
  conversation.push({
    role: "user",
    content: i % 7 === 0 ? "" : `질문 ${i}`,
    skill,
    attachments: i % 7 === 0 ? [{ name: `파일${i}.pdf` }] : undefined,
    setup: skill === "evaluation-draft" ? SETUP : null,
  });
  conversation.push({
    role: "assistant",
    content: `답변 ${i} ${"긴 내용 ".repeat(i % 5 === 0 ? 60 : 1)}`,
    skill,
    draft: i % 4 === 0 ? ({ kind: "evaluation" } as never) : null,
    review: i % 9 === 0 ? ({ items: [] } as never) : null,
  });
}

const ALL_SKILLS = Object.keys(LEGACY_SKILL_LABEL) as TAlterSkillId[];

describe("buildHistoryForSkill (AlterPanel에서 옮김)", () => {
  it.each(ALL_SKILLS)("%s: 옮기기 전과 결과가 같다", (skill) => {
    expect(buildHistoryForSkill(conversation, skill)).toEqual(
      legacyBuildHistoryForSkill(conversation, skill)
    );
  });

  it("chat은 최근 20개, draft는 최근 8개", () => {
    expect(buildHistoryForSkill(conversation, "chat")).toHaveLength(20);
    expect(buildHistoryForSkill(conversation, "evaluation-draft")).toHaveLength(
      8
    );
  });

  it("이전 결과는 요약 줄로 줄인다", () => {
    const rows = buildHistoryForSkill(
      [
        { role: "user", content: "평가 초안", skill: "evaluation-draft" },
        {
          role: "assistant",
          content: "가".repeat(300),
          skill: "evaluation-draft",
        },
      ],
      "chat"
    );
    expect(rows[1].content.startsWith("[이전 평가 결과] ")).toBe(true);
    expect(rows[1].content.length).toBe("[이전 평가 결과] ".length + 200);
  });

  it("챗봇에는 마지막 초안이 문서일 때만 그 본문을 싣는다", () => {
    const doc = (title: string, content: string) => ({ role: "assistant" as const, content: "썼습니다", skill: "chat", draft: { kind: "document", title, content } as never });
    const rows = buildHistoryForSkill([doc("첫 안내문", "첫 본문"), { role: "user", content: "시험지도" }, doc("쪽지시험", "둘째 본문")], "chat");
    expect(rows[0].content).not.toContain("첫 본문");
    expect(rows[2].content).toContain("[작성한 문서「쪽지시험」");
    expect(rows[2].content).toContain("둘째 본문");
  });

  it.each(ALL_SKILLS)(
    "%s: setup이 있어도 설정 문구가 들어가지 않고 키는 role·content뿐이다",
    (skill) => {
      const rows = buildHistoryForSkill(conversation, skill);
      const json = JSON.stringify(rows);
      expect(json).not.toMatch(/설정제목|설정조각|설정값/);
      rows.forEach((row) =>
        expect(Object.keys(row).sort()).toEqual(["content", "role"])
      );
    }
  );
});

describe("buildHistoryForSkill — 보내기 실패", () => {
  it("실패 말풍선과 그 질문은 기록에 넣지 않는다", () => {
    const rows = buildHistoryForSkill(
      [
        { id: "u1", role: "user", content: "앞 질문" },
        { id: "a1", role: "assistant", content: "앞 답" },
        { id: "u2", role: "user", content: "실패한 질문" },
        {
          id: "f1",
          role: "assistant",
          content: "네트워크에 연결할 수 없습니다.",
          failure: { userMsgId: "u2" },
        },
      ],
      "chat"
    );
    expect(rows.map((row) => row.content)).toEqual(["앞 질문", "앞 답"]);
  });
});

describe("바로 앞 주고받음은 스킬이 달라도 남긴다(#2291 재검증)", () => {
  it("에이전트가 되물은 말에 「응답」 모드로 답할 때 그 물음과 처음 요청이 기록에 남는다", () => {
    const rows = buildHistoryForSkill(
      [
        { role: "user", content: "옛 문서 요청", skill: "document-draft" },
        { role: "assistant", content: "옛 문서", skill: "document-draft" },
        { role: "user", content: "병원비 기안문 만들어줘", skill: "form-response-draft" },
        { role: "assistant", content: "쓸 사실이 더 필요해요.\n- 진료일\n알려 주시면 바로 초안을 만들게요.", skill: "agent" },
      ],
      "form-response-draft"
    );
    expect(rows.map((r) => r.content)).toEqual([
      "병원비 기안문 만들어줘",
      "쓸 사실이 더 필요해요.\n- 진료일\n알려 주시면 바로 초안을 만들게요.",
    ]);
  });
});

describe("앞서 만든 문서 여럿(#2884)", () => {
  const doc = (title: string, content: string): HistoryMessageLike =>
    ({ role: "assistant", content: `${title}을 만들었습니다.`, skill: "agent", draft: { kind: "document", title, content } }) as unknown as HistoryMessageLike;
  const ask: HistoryMessageLike = { role: "user", content: "이어서 해 줘", skill: "agent" };

  it("가장 최근 것이 아니어도, 말이 많이 쌓여도 뒷부분까지 넘긴다", () => {
    const a = doc("A형", `${"지문 ".repeat(900)}채점 기준: 25점`);
    const rows = buildHistoryForSkill([ask, a, ask, doc("B형", "나 ".repeat(900)), ...Array.from({ length: 10 }, () => ask)], "agent");
    expect(rows[1].content).toContain("채점 기준: 25점");
  });

  it("합친 길이를 넘긴 오래된 문서는 줄이고 잘렸다고 적는다", () => {
    const long = (name: string) => doc(name, `${"가".repeat(11000)}끝줄`);
    const rows = buildHistoryForSkill([ask, long("하나"), ask, long("둘"), ask, long("셋"), ask], "agent");
    expect(rows[1].content).toContain("뒷부분은 기록에 싣지 못했습니다");
    expect(rows[1].content.length).toBeLessThan(1700);
    expect(rows[3].content).toContain("끝줄");
    expect(rows[5].content).toContain("끝줄");
  });
});

test("멈춘 질문은 기록에 남고, 실패한 질문은 빠진다", () => {
  const turn = (id: string, stopped?: boolean): HistoryMessageLike[] => [
    { id, role: "user", content: `${id} 해 줘`, skill: "agent" },
    { id: `${id}-f`, role: "assistant", content: "끝", skill: "agent", failure: { userMsgId: id, stopped } },
  ];
  expect(buildHistoryForSkill([...turn("멈춤", true), ...turn("실패")], "agent").map((row) => row.content)).toEqual(["멈춤 해 줘"]);
});

test("에이전트에는 다른 스킬이 만든 초안이 두 번째 이어 쓴 말에도 남는다", () => {
  const rows = buildHistoryForSkill(
    [
      { role: "user", content: "평가 초안 써 줘", skill: "evaluation-draft" },
      { role: "assistant", content: "2명을 썼습니다.", skill: "evaluation-draft", draft: { kind: "evaluation", targetLabels: ["세특"], fillEmptyOnly: true, csv: "", rows: [{ studentId: "1", studentName: "남구름", values: { 세특: "방형구로 조사함" } }] } },
      { role: "user", content: "문새벽 것만 줄여 줘", skill: "agent" },
      { role: "assistant", content: "줄였습니다.", skill: "agent" },
      { role: "user", content: "남구름도", skill: "agent" },
    ],
    "agent"
  );
  expect(rows).toHaveLength(5);
  expect(rows[1].content).toContain("- 세특: 방형구로 조사함");
});

it("쓰다가 멈춘 답은 쓴 데까지 기록에 남기고, 실패한 답과 그 질문은 뺀다", () => {
  const ask = (id: string, content: string) => ({ id, role: "user" as const, content, skill: "chat" });
  const cut = (userMsgId: string, stopped: boolean) => ({ role: "assistant" as const, content: "안내 글", skill: "chat", failure: { userMsgId, stopped, said: "첫째는 줄 세우기예요." } });
  const rows = buildHistoryForSkill([ask("u1", "활동 추천"), cut("u1", true), ask("u2", "실패한 말"), cut("u2", false)], "chat");
  expect(rows.map((row) => row.content)).toEqual(["활동 추천", "첫째는 줄 세우기예요.\n[사용자가 여기서 멈춤]"]);
});

it("다시 연 대화에서도 쓰다가 멈춘 답은 멈춘 답으로 적는다", () => {
  const rows = buildHistoryForSkill(
    [
      { role: "user", content: "활동 추천", skill: "chat" },
      { role: "assistant", content: "첫째는 줄 세우기예요.", skill: "chat", outcome: { state: "stopped" } },
      { role: "user", content: "둘째도", skill: "chat" },
      { role: "assistant", content: "둘째는 짝 찾기예요.", skill: "chat", outcome: { state: "read" } },
    ],
    "chat"
  );
  expect(rows[1].content).toBe("첫째는 줄 세우기예요.\n[사용자가 여기서 멈춤]");
  expect(rows[3].content).toBe("둘째는 짝 찾기예요.");
});

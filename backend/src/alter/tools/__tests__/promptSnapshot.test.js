import { readFileSync } from "fs";
import { join } from "path";
import { buildAgentSystemPrompt } from "../../../services/alterAgentProtocol.js";
import { createAgentTools } from "../../../services/alterAgentTools.js";
import { disabledCapabilityHints } from "../registry.js";

const saved = JSON.parse(
  readFileSync(join(process.cwd(), "src/alter/tools/__tests__/prompt-snapshot.json"), "utf8")
);

/** 쓰기 도구가 있으면 프롬프트에 지금 시각이 들어간다. 스냅숏은 한 시각으로 고정한다. */
const NOW = new Date("2026-12-08T07:00:00Z");

const cases = [
  { id: "native-default", protocol: "native", deps: {} },
  // 보드·활동 이야기가 아닌 턴: 활동 만들기·고치기를 싣지 않는다.
  { id: "native-not-board", protocol: "native", deps: { boardWork: false } },
  { id: "fence-default", protocol: "fence", deps: {} },
  { id: "native-no-schedule", protocol: "native", deps: { includeScheduleTool: false } },
  {
    id: "native-trigger",
    protocol: "native",
    deps: { includeTriggerTool: true, includeScheduleTool: false },
  },
  { id: "native-all", protocol: "native", deps: { includeTriggerTool: true } },
  { id: "fence-all", protocol: "fence", deps: { includeTriggerTool: true } },
  {
    id: "native-context",
    protocol: "native",
    deps: {},
    pageNote: "수업 · 문학",
    guidelines: "학교 지침 한 줄",
  },
];

const meaning = (text) =>
  String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .sort();

/** Lines that moved, with no added or removed text. */
const orderDiff = (before, after) => {
  const beforeLines = String(before).split("\n");
  const afterLines = String(after).split("\n");
  const added = meaning(after).filter((line) => !meaning(before).includes(line));
  const removed = meaning(before).filter((line) => !meaning(after).includes(line));
  const moved = [];
  afterLines.forEach((line, to) => {
    if (!line.trim()) return;
    const from = beforeLines.indexOf(line);
    if (from !== to) moved.push({ from, to, line });
  });
  return { added, removed, moved };
};

describe("assembled agent prompt", () => {
  test("same tool set keeps the same lines; only rule order moves", () => {
    const summaries = [];
    for (const row of cases) {
      const actual = buildAgentSystemPrompt({
        tools: createAgentTools(row.deps),
        protocol: row.protocol,
        pageNote: row.pageNote || "",
        guidelines: row.guidelines || "",
        now: NOW,
      });
      const before = saved[row.id];
      const diff = orderDiff(before, actual);
      expect({ id: row.id, added: diff.added, removed: diff.removed }).toEqual({
        id: row.id,
        added: [],
        removed: [],
      });
      expect(meaning(actual)).toEqual(meaning(before));
      if (actual !== before) {
        summaries.push(
          [
            row.id,
            ...diff.moved.map((rowMove) => `${rowMove.from}→${rowMove.to} ${rowMove.line}`),
          ].join("\n")
        );
      }
    }
    const shown = summaries.join("\n\n");
    if (shown) {
      expect(shown).toContain("native-default");
      expect(shown).toContain("어디서/어떻게/방법을 함께 물으면 search_product_guide도 같은 턴에 호출하세요");
      expect(shown).toContain("source=board");
    }
    expect(shown).not.toContain("\n+");
    expect(shown).not.toContain("\n-");
  });

  test("chat prompts list the wrapped skill tools and unattended prompts do not", () => {
    const chat = buildAgentSystemPrompt({ tools: createAgentTools({}), protocol: "native" });
    expect(chat).toContain("search_school_data");
    expect(chat).toContain("lookup_credit_rules");
    expect(chat).toContain("get_current_screen");
    expect(chat).toContain("학사 데이터는 search_school_data만 사용하세요");
    const unattended = buildAgentSystemPrompt({
      tools: createAgentTools({ includeScheduleTool: false }),
      protocol: "native",
    });
    expect(unattended).not.toContain("search_school_data");
    expect(unattended).not.toContain("lookup_credit_rules");
    expect(unattended).not.toContain("get_current_screen");
    expect(unattended).toContain("get_my_todos");
    expect(unattended).toContain("get_pending_approvals");
    expect(unattended).toContain("get_form_submission_status");
    expect(unattended).toContain("get_calendar");
    expect(unattended).toContain("get_my_courses");
    expect(unattended).not.toContain("web_search");
    expect(unattended).not.toContain("generate_image");
    expect(chat).not.toContain("generate_image");
    const web = buildAgentSystemPrompt({
      tools: createAgentTools({ includeScheduleTool: false, webSearchEnabled: true }),
      protocol: "native",
    });
    expect(web).toContain("web_search");
    expect(web).toContain("학생 이름, 성적, 연락처");
    expect(web).toContain("제목만");
    const off = buildAgentSystemPrompt({
      tools: createAgentTools({}),
      protocol: "native",
      disabledHints: disabledCapabilityHints({}),
    });
    expect(off).toContain("웹 검색은 꺼져 있습니다.");
    expect(off).toContain("AI 설정");
    expect(off).toContain("이미지 생성은 꺼져 있습니다.");
    expect(off).not.toContain("web_search를 호출");
    const scheduled = buildAgentSystemPrompt({
      tools: createAgentTools({ includeScheduleTool: false, imageGenRequested: true, webSearchEnabled: true }),
      protocol: "native",
      disabledHints: disabledCapabilityHints({
        includeScheduleTool: false,
        imageGenRequested: true,
        webSearchEnabled: true,
      }),
    });
    expect(scheduled).toContain("예약과 이벤트에서는 이미지를 만들지 않습니다.");
    expect(scheduled).not.toContain("이미지 생성은 꺼져 있습니다.");
    const image = buildAgentSystemPrompt({
      tools: createAgentTools({ imageGenEnabled: true }),
      protocol: "native",
    });
    expect(image).toContain("generate_image");
    expect(image).toContain("실존하는 사람의 그림은 거절됩니다");
  });

  test("removing a tool removes only that tool's hints", () => {
    const tools = createAgentTools().filter((tool) => tool.name !== "search_product_guide");
    const prompt = buildAgentSystemPrompt({ tools, protocol: "native" });
    expect(prompt).not.toContain("search_product_guide도 같은 턴에 호출");
    expect(prompt).not.toContain("메뉴·알림·기능은 search_product_guide");
    expect(prompt).toContain("emptyCourses는 수강생 없는 수업 수입니다");
    expect(prompt).toContain("manage_schedule은 저장하지 않습니다");
  });
});

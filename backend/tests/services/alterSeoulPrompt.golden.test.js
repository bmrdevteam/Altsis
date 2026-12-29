/**
 * 서울 학원(= 시간대를 저장하지 않은 모든 학원)에 가는 Alter 프롬프트·도구 정의는 글자까지 그대로다.
 * 한 글자라도 바뀌면 제공자의 프롬프트 캐시와 평가 기준선이 움직인다(계획 「사용자 결정」 6).
 * 골든은 학교 시간대를 넣기 전(T4 앞) 코드로 뜬 해시다. 프롬프트나 도구 설명·인자를 일부러 고쳤을 때는 다시 뜬다
 * (어긋난 도구 이름이 `tools` 칸에 보인다): UPDATE_ALTER_PROMPT_GOLDEN=1 로 이 파일만 돌린다.
 * 「지금」 줄의 날짜 글은 Intl이 적어 Node 판마다 다를 수 있으므로 해시에 넣지 않고, 옛 식과 같은지만 본다.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { buildAgentSystemPrompt, seoulNowLabel } from "../../src/services/alterAgentProtocol.js";
import { createAgentTools, toFenceText, toNativeTools } from "../../src/alter/tools/registry.js";

const file = path.join(__dirname, "__fixtures__", "alterSeoulPrompt.golden.json");
const sha = (text) => crypto.createHash("sha256").update(text).digest("hex");
const NOWS = ["2026-12-24T14:59:59Z", "2026-12-24T15:00:00Z", "2026-03-01T02:00:00Z"];
/** 학교 시간대를 넣기 전의 「지금」 식 그대로. */
const oldNowLabel = (now) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
const NOW_LINE = /^지금: (.*) \(한국 시간\)$/m;

const snapshot = (extra = {}) => {
  const tools = createAgentTools({});
  // 도구마다의 해시: 어긋났을 때 어느 도구의 설명·인자가 바뀌었는지 바로 보인다.
  const out = { tools: Object.fromEntries(tools.map((tool) => [tool.name, sha(JSON.stringify([tool.label, tool.description, tool.arguments, tool.parameters, tool.promptHints])).slice(0, 12)])) };
  for (const provider of ["anthropic", "openai"]) out[`native:${provider}`] = sha(JSON.stringify(toNativeTools(provider, tools)));
  out.fenceText = sha(toFenceText(tools));
  for (const protocol of ["fence", "native"]) {
    for (const iso of NOWS) {
      const now = new Date(iso);
      const text = buildAgentSystemPrompt({ tools, protocol, now, userLabel: "김교사", pageNote: "수업 화면", guidelines: "지침", memory: "- 기억", ...extra });
      expect(NOW_LINE.exec(text)?.[1]).toBe(oldNowLabel(now));
      out[`${protocol}:${iso}`] = sha(text.replace(NOW_LINE, "지금: <NOW> (한국 시간)"));
    }
  }
  return out;
};

describe("서울 학원의 Alter 프롬프트 — 글자까지 그대로", () => {
  test("시간대를 넣기 전에 뜬 골든과 같다(시간대 없음 = 서울 명시)", () => {
    const now = snapshot();
    if (process.env.UPDATE_ALTER_PROMPT_GOLDEN === "1") fs.writeFileSync(file, `${JSON.stringify(now, null, 2)}\n`);
    const golden = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(now).toEqual(golden);
    expect(snapshot({ timeZone: "Asia/Seoul" })).toEqual(golden);
  });

  test("「지금」은 옛 식과 같은 글자다", () => {
    for (const iso of NOWS) expect(seoulNowLabel(new Date(iso))).toBe(oldNowLabel(new Date(iso)));
  });
});

const NY = "America/New_York";
describe("시간대를 저장한 학원의 Alter 프롬프트", () => {
  const tools = createAgentTools({});
  const now = new Date("2026-12-24T16:00:00Z"); // 서울 12/25(금) 01:00, 뉴욕 12/24(목) 11:00
  const build = (extra) => buildAgentSystemPrompt({ tools, protocol: "fence", now, guidelines: "회의는 한국 시간 9시", ...extra });

  test("「지금」·달력·시간대 말이 그 학교 시간대 판이다", () => {
    const text = build({ timeZone: NY });
    expect(text).toContain(`지금: ${seoulNowLabel(now, NY)} (학교 시간(${NY}))`);
    expect(seoulNowLabel(now, NY)).toMatch(/12\. 24\..*11:00/);
    expect(text).toContain(`시간대 표시가 없는 날짜·시각은 학교 시간(${NY})입니다`);
    expect(text).toMatch(/내일 12\/25\(금\)/); // 서울이면 내일은 12/26(토)
    // 서버가 쓴 글에는 「한국 시간」이 남지 않고, 사용자가 쓴 글(학교 지침)은 건드리지 않는다.
    expect(text.split("한국 시간").length - 1).toBe(1);
    expect(text).toContain("학교 지침:\n회의는 한국 시간 9시");
  });

  test("바꾼 판은 서울 판에서 시간대 말과 「지금」·달력만 다르다(글을 따로 복사해 두지 않는다)", () => {
    const seoul = build({});
    const other = build({ timeZone: NY });
    expect(seoul).not.toContain("학교 시간(");
    const head = (text) => text.slice(0, text.indexOf("\n지금: "));
    expect(head(other)).toBe(head(seoul).replaceAll("한국 시간", `학교 시간(${NY})`));
    expect(head(seoul)).toContain("한국 시간");
  });
});

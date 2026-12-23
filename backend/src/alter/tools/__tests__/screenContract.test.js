/**
 * 화면 문맥 계약(계획 5단계). 화면 종류와 목록 항목 종류는 프런트와 백엔드가 같은 이름을 쓴다.
 * 화면이 새 pageType을 보내면 백엔드 화면 이름표가 있어야 하고, 목록 항목 종류는 screenContext가 아는 것이어야 한다.
 */
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { screenItems } from "../../core/screenContext.js";
import { PAGE_TYPE_LABELS } from "../../../services/alterCorePrompt.js";

const frontendTexts = () => {
  const dir = join(process.cwd(), "../frontend/src");
  return readdirSync(dir, { recursive: true })
    .map(String)
    .filter((path) => (path.endsWith(".ts") || path.endsWith(".tsx")) && !/\.test\.tsx?$/.test(path))
    .map((path) => readFileSync(join(dir, path), "utf8"));
};

const quoted = (texts, re) => new Set(texts.flatMap((text) => [...text.matchAll(re)].map((m) => m[1])));

describe("화면 문맥 계약", () => {
  const texts = frontendTexts();

  test("화면이 보내는 pageType마다 백엔드 화면 이름표가 있다", () => {
    const sent = [...quoted(texts, /pageType:\s*"([a-z-]+)"/g)];
    expect(sent.length).toBeGreaterThan(10);
    expect(sent.filter((type) => !PAGE_TYPE_LABELS[type])).toEqual([]);
  });

  test("목록 항목 종류는 화면 모양이 아는 것이다", () => {
    // 스냅샷 항목을 getChatSnapshot 밖의 파일로 옮겨도 읽는다(보드 활동 항목이 boardAlterContext.ts로 옮겨 이 검사가 0개를 셌다).
    // 「kind: "…" as const, title:」 모양은 화면 목록 항목에만 쓴다.
    const kinds = [...quoted(texts, /kind:\s*"([a-z]+)"\s+as const,\s*title:/g)];
    expect(kinds.length).toBeGreaterThan(0);
    for (const kind of kinds) expect(screenItems({ chatSnapshot: { items: [{ kind, title: "가" }] } }, kind)).toHaveLength(1);
  });
});


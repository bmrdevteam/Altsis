/**
 * 쓰기 도구가 결과에 적는 refresh 범위마다 그 범위를 듣는 화면이 있어야 한다(#1260).
 *
 * 범위를 보내기만 하고 듣는 화면이 없으면, 카드를 눌러 DB는 바뀌어도 열린 목록은 그대로라
 * 사용자는 "반영되지 않았다"고 본다(양식 보관·복원·복사 뒤 양식 목록이 그랬다).
 */
import { readdirSync, readFileSync } from "fs";
import { join } from "path";

const walk = (dir, exts) =>
  readdirSync(dir, { recursive: true })
    .map(String)
    .filter((path) => exts.some((ext) => path.endsWith(ext)) && !path.includes("__tests__"))
    .map((path) => readFileSync(join(dir, path), "utf8"));

/** `head"범위"` 꼴의 따옴표 안 글자를 모두 모은다. */
const quotedAfter = (texts, head) => {
  const found = new Set();
  for (const text of texts) {
    let at = text.indexOf(head);
    while (at !== -1) {
      const start = at + head.length;
      const end = text.indexOf('"', start);
      if (end > start) for (const one of text.slice(start, end).split(",")) if (one.trim()) found.add(one.trim());
      at = text.indexOf(head, start);
    }
  }
  return found;
};

describe("Alter refresh 범위와 화면 듣기", () => {
  const sent = quotedAfter(walk(join(process.cwd(), "src/alter"), [".js"]), 'refresh: "');
  const heard = quotedAfter(walk(join(process.cwd(), "../frontend/src"), [".ts", ".tsx"]), 'onAlterRefresh("');

  test("도구가 보내는 범위를 읽었다", () => {
    expect(sent.has("forms")).toBe(true);
    expect(sent.has("boards")).toBe(true);
  });

  test("보내는 범위마다 듣는 화면이 있다", () => {
    expect([...sent].filter((scope) => !heard.has(scope))).toEqual([]);
  });
});

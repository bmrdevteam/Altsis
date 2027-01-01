import { readFileSync } from "fs";
import { join } from "path";

test("활동 「더보기」의 항목은 모두 키보드로 누를 수 있는 단추다", () => {
  const source = readFileSync(join(__dirname, "AltFormList.tsx"), "utf8");
  const items = source.match(/<(\w+)[^<>]*?className=\{(?:style\.formActionItem\}|`\$\{style\.formActionItem\})/g) || [];
  expect(items.length).toBeGreaterThan(5);
  expect(items.filter((tag) => !tag.startsWith("<button"))).toEqual([]);
});

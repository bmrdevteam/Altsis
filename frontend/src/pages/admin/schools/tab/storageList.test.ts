/** 저장 용량 목록: 좁은 카드에서 수가 한 글자씩 꺾이거나 카드 밖으로 나가지 않게, 줄어드는 칸은 이름뿐이다. */
import { readFileSync } from "fs";
import { join } from "path";

const css = readFileSync(join(__dirname, "dashboard.module.scss"), "utf8");
const rule = (name: string) => css.match(new RegExp(`\\n\\.${name} \\{([^}]*)\\}`))?.[1] ?? "";

test("이름 칸만 0까지 줄고 수 칸은 글자 폭을 지킨다", () => {
  expect(rule("storageList")).toContain("grid-template-columns: minmax(0, max-content) minmax(40px, 1fr) max-content;");
  expect(rule("storageName")).toContain("text-overflow: ellipsis;");
  expect(rule("storageInfo")).toContain("white-space: nowrap;");
});

test("한 줄에 둘 자리가 없는 카드는 창이 넓어도 줄마다 위아래로 쌓는다", () => {
  expect(rule("storageSection")).toContain("container-type: inline-size;");
  expect(css).toMatch(/@container \(max-width: 300px\) \{\s+@include storage-stacked;/);
});

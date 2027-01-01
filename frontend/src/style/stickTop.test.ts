/**
 * 안쪽 여백이 있는 스크롤 칸에서 top: 0인 붙은 줄은 그 여백만큼 내려와 붙어, 틈으로 밑의 글이 비친다.
 * 스크롤 칸이 여백을 --stick-top으로 알리고 붙은 줄이 그것을 쓴다.
 */
import { readFileSync } from "fs";
import { join } from "path";

const read = (file: string) => readFileSync(join(__dirname, "..", file), "utf8");

test.each([
  "style/pages/courses/courseDesign.module.scss",
  "style/pages/courses/course.module.scss",
  "style/pages/enrollment.module.scss",
])("%s: 화면 여백과 --stick-top이 짝이 맞는다", (file) => {
  const pads = Array.from(read(file).matchAll(/padding: (\d+)px;\s+--stick-top: -(\d+)px;/g));
  expect(pads.length).toBeGreaterThan(0);
  pads.forEach(([, pad, stick]) => expect(stick).toBe(pad));
});

test.each([
  "pages/courses/view/_components/designHead.module.scss",
  "pages/boards/altBoard/output/output.module.scss",
  "pages/boards/altBoard/record/record.module.scss",
  "pages/archive/archiveConflict.module.scss",
])("%s: 붙은 줄이 --stick-top을 쓴다", (file) => {
  expect(read(file)).toContain("top: var(--stick-top, 0px);");
});

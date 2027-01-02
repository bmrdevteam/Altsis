/** 기본 활동의 디자인과 활동지: 쓰는 그림이 앱에 있고, 흑백으로도 읽히고, 표가 종이 폭을 넘지 않는다. */
import fs from "node:fs";
import { loadTemplateSeeds } from "../../src/services/templateSeeds.js";
import { OUTPUT_LOOKS, TONES } from "../../scripts/lib/templateSeeds/outputLooks.js";

const ART = new URL("../../../frontend/public/paper-art/", import.meta.url);
/** A4에서 좌우 여백을 뺀 너비 */
const PAPER_WIDTH = 656;
let activities;
const text = (file) => JSON.stringify([file.payload.output?.content ?? "", ...file.payload.fields.map(({ content }) => content ?? "")]);

beforeAll(async () => {
  activities = (await loadTemplateSeeds()).filter(({ file }) => file.kind === "boardActivity");
});

test("쓰는 그림은 모두 앱에 있다(쓰지 않게 된 그림도 학교가 적용한 서류가 가리키므로 지우지 않는다)", () => {
  const used = new Set(activities.flatMap(({ file }) => [...text(file).matchAll(/paper-art\/([\w-]+\.svg)/g)].map((one) => one[1])));
  const kept = new Set(fs.readdirSync(ART));
  expect([...used].filter((name) => !kept.has(name))).toEqual([]);
});

test("디자인이 가리키는 활동이 있고, 기안은 꾸미지 않는다", () => {
  const names = new Set(activities.map(({ name }) => name));
  expect(Object.keys(OUTPUT_LOOKS).filter((name) => !names.has(name))).toEqual([]);
  const plain = activities.filter(({ name, file }) => file.payload.output && !OUTPUT_LOOKS[name] && file.category !== "worksheet");
  expect(plain.map(({ file }) => file.title).sort()).toEqual(["기안", "상장"]);
});

const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((one) => (one <= 0.04045 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};
test.each(Object.entries(TONES))("%s: 글자가 바탕에서 흑백으로도 읽힌다", (_, { main, deep, soft, spark }) => {
  for (const pair of [[main, soft], [main, "#ffffff"], ["#ffffff", deep]]) expect(contrast(...pair)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(spark, deep)).toBeGreaterThanOrEqual(3);
});

describe("활동지", () => {
  const sheets = () => activities.filter(({ file }) => file.category === "worksheet");
  test("초·중·고의 과목마다 하나씩, 빈 틀과 영어 활동지까지 있다", () => {
    const names = sheets().map(({ name }) => name);
    for (const level of ["elementary", "middle", "high"]) for (const subject of ["korean", "english", "math", "social", "science", "blank"]) expect(names).toContain(`activity-worksheet-${level}-${subject}.json`);
    expect(sheets().filter(({ file }) => file.locale === "en").length).toBe(9);
  });
  test("빈칸과 네모는 글자 그림이 아니라 쓰고 누르는 자리다", () => {
    for (const { name, file } of sheets()) {
      const { content } = file.payload.fields[0];
      expect([name, content.match(/_{4,}|[☐□]|\\square/g)]).toEqual([name, null]);
    }
    const slots = sheets().filter(({ file }) => /<u>\u00a0+<\/u>/.test(file.payload.fields[0].content));
    const ticks = sheets().filter(({ file }) => file.payload.fields[0].content.includes("data-inline-checkbox"));
    expect([slots.length, ticks.length > 15]).toEqual([sheets().length, true]);
  });
  test("학생이 쓰는 글이 곧 종이 한 장이고, 표는 종이 폭을 넘지 않는다", () => {
    for (const { name, file } of sheets()) {
      const [sheet] = file.payload.fields;
      expect([name, sheet.type]).toEqual([name, "docResponse"]);
      for (const [row] of sheet.content.matchAll(/<tr>.*?<\/tr>/gs)) {
        const widths = [...row.matchAll(/colwidth="([\d,]+)"/g)].flatMap((one) => one[1].split(",").map(Number));
        expect([name, widths.reduce((sum, one) => sum + one, 0) <= PAPER_WIDTH]).toEqual([name, true]);
      }
    }
  });
});

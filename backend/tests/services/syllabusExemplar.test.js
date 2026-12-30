/** 강의계획서 견본: 모델이 내는 꼴 그대로이고, 적힌 셈이 맞으며, 앞 초안을 고칠 때는 보이지 않는다. */
import { syllabusExemplarNote } from "../../src/alter/core/syllabusExemplar.js";
import { buildSyllabusDraftPrompt } from "../../src/services/aiSkills.js";

const items = JSON.parse(/<견본>\n([\s\S]*)\n<\/견본>/.exec(syllabusExemplarNote())[1]).items;
const valueOf = (field) => items.find((one) => one.field === field).value;

test("비율은 더해서 100%이고, 비율을 단 요소마다 기준이 하나씩 있다", () => {
  const [head, ...lines] = valueOf("평가방법").split("\n");
  const parts = [...head.matchAll(/([^,\d]+) (\d+)%/g)].map(([, name, share]) => [name.trim(), Number(share)]);
  expect(parts.reduce((all, [, share]) => all + share, 0)).toBe(100);
  parts.forEach(([name]) => expect(lines.some((line) => line.startsWith(`· ${name}:`))).toBe(true));
});

test("3주차의 평균과 빠르기를 다시 셈해도 같다", () => {
  const text = valueOf("3주차 학습내용");
  const [a, b, c, mean, speed] = /(\d+)초, (\d+)초, (\d+)초이면 평균 (\d+)초이고 1초에 ([\d.]+)m/.exec(text).slice(1).map(Number);
  expect((a + b + c) / 3).toBe(mean);
  expect(Number(/(\d+)m 구간/.exec(text)[1]) / mean).toBe(speed);
});

test("주마다 물음과 남는 것이 있다", () => {
  const weeks = items.filter(({ field }) => field.includes("주차"));
  expect(weeks).toHaveLength(4);
  weeks.forEach(({ value }) => expect(value).toMatch(/^물음: .+\?\n[\s\S]+\n남는 것: .+$/));
});

test("새로 쓸 때만 견본을 보이고, 앞 초안을 고칠 때는 보이지 않는다", () => {
  const fields = [{ name: "수업목표" }];
  expect(buildSyllabusDraftPrompt({ sourceText: "중3 파이썬 기초" }, {}, fields)).toContain("<견본>");
  expect(buildSyllabusDraftPrompt({ sourceText: "목표를 줄여 줘", revisionBlock: "## 앞 초안" }, {}, fields)).not.toContain("<견본>");
});

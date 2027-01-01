/** 기본 문서 템플릿(seed/templates)마다: 칸을 모두 채워도 양식의 글자·표 열·줄 수가 그대로인가(#2778). */
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { fillDoc, mayHaveMoreSlots, readDoc, slotsOf, unsaidNumbers } from "../templateDoc.js";

const DIR = join(process.cwd(), "seed/templates");
const docs = readdirSync(DIR)
  .map((file) => JSON.parse(readFileSync(join(DIR, file), "utf8")))
  .filter((one) => one.kind === "boardPost");
// 표 줄만 본다: 빈 구역(「## 목표」)을 채우면 글 줄은 늘어난다.
const columns = (text) => text.split("\n").filter((line) => line.trim().startsWith("|")).map((line) => line.split("|").length);

const valueOf = (slot) => (slot.kind === "check" ? slot.options[0] : slot.kind === "rows" ? slot.columns.map(() => "◆").join(" | ") : "◆");
// 품목 줄의 번호는 코드가 채우고, 고르는 칸은 네모만 바뀐다. 「○○○」과 밑줄은 값이 들어갈 자리라 채우면 없어진다.
const bareText = (text) => text.replace(/[☑☐]/g, "□").replace(/\[v\]/g, "[ ]").replace(/[\s○_]/g, "").replace(/\|\d+\|/g, "||");

test("기본 문서 템플릿이 있다", () => expect(docs.length).toBeGreaterThan(5));

test.each(docs.map((one) => [one.title, one.payload.content]))("「%s」", (_title, content) => {
  const slots = slotsOf(content);
  expect(slots.length).toBeGreaterThan(0);
  const filled = fillDoc(content, slots.map((slot) => ({ slot: slot.index + 1, value: valueOf(slot) })));
  const checks = slots.filter((slot) => slot.kind === "check").length;
  expect((filled.match(/◆/g) || []).length).toBeGreaterThanOrEqual(slots.length - checks);
  expect(bareText(filled.replaceAll("◆", ""))).toBe(bareText(content));
  expect(columns(filled)).toEqual(columns(content));
  expect(fillDoc(content, [])).toBe(content);
  expect(readDoc(content)).toMatchObject({ slotCount: slots.length, text: expect.stringContaining(`[칸 ${slots.length}: `) });
});

test("빈 자리가 많은 양식은 뒤에 칸이 더 있을 수 있음을 안다", () => {
  const rows = (n) => [...Array.from({ length: n }, (_, i) => `- 항목${i}: `)].join("\n");
  expect([mayHaveMoreSlots(rows(2)), mayHaveMoreSlots(rows(90))]).toEqual([false, true]);
});

test("칸이 없는 글은 그대로다", () => {
  expect(slotsOf("그냥 글입니다.")).toEqual([]);
  expect(fillDoc("그냥 글입니다.", [{ slot: 1, value: "값" }])).toBe("그냥 글입니다.");
});

test("대화에 나온 숫자는 쉼표·앞 0이 달라도 지어낸 것으로 보지 않는다", () => {
  expect(unsaidNumbers([{ value: "3월 02일, 12,000원, 5개" }], "3월 2일에 12000원")).toEqual(["5"]);
});

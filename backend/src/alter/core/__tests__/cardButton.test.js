/** 모델에 주는 확인 카드 단추 이름이 화면의 것과 같은가 */
import { readFileSync } from "fs";
import { join } from "path";
import { BUTTON_RULES, BUTTON_WORDS, buttonNote } from "../cardButton.js";

const front = (path) => readFileSync(join(process.cwd(), "../frontend/src", path), "utf8");

test("단추를 고르는 규칙이 화면과 같다", () => {
  const source = front("layout/navbar/alterUi/confirmLabels.ts");
  const table = source.slice(source.indexOf("const RUN_WORDS"), source.indexOf("export const runWord"));
  const rules = [...table.matchAll(/\[\/(.+?)\/, "(\w+)"\]/g)].map(([, id, word]) => [id, word]);
  expect(rules).toEqual(BUTTON_RULES.map(([id, word]) => [id.source, word]));
});

test.each(["ko", "en"])("단추 이름이 %s 사전과 같다", (lang) => {
  const { word, go } = JSON.parse(front(`i18n/locales/${lang}/alter.json`)).card;
  expect(Object.fromEntries(Object.entries(BUTTON_WORDS).map(([key, text]) => [key, text[lang]]))).toEqual({ ...word, go });
});

test("관리 도구는 「진행」, 저장 도구는 「저장」", () => {
  expect(buttonNote("manage_record_form")).toBe("(카드의 단추: 「진행」, 영어 화면은 “Run”)");
  expect(buttonNote("write_batch")).toContain("「진행」");
  expect(buttonNote("save_student_records")).toContain("「저장」");
  expect(buttonNote("create_calendar_event")).toContain("「추가」");
  expect(buttonNote("create_activity")).toContain("「만들기」");
});

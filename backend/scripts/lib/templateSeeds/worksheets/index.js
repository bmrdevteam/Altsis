/**
 * 활동지: 학생에게 나눠 주는 교과서 같은 한 장. 활동 하나로 둔다 — 학생이 화면에서 칸에 답을 적어 내거나, 「출력」에서 A4로 인쇄한다.
 * 지문과 문제는 모두 새로 썼다. 예로 든 수와 조사는 지어낸 것이라고 활동지에 적는다.
 */
import { ONCE, REPLY, REQUIRED, field, paper } from "../fields.js";
import { whole } from "../outputParts.js";
import { ELEMENTARY } from "./elementary.js";
import { ENGLISH } from "./english.js";
import { HIGH } from "./high.js";
import { MIDDLE } from "./middle.js";

const WORDS = { ko: { sheet: "활동지", reply: "선생님의 말" }, en: { sheet: "Worksheet", reply: "Teacher feedback" } };

const SHEETS = [
  ...[...ELEMENTARY, ...MIDDLE, ...HIGH].map((one) => ({ ...one, locale: "ko" })),
  ...ENGLISH.map((one) => ({ ...one, locale: "en" })),
].map(({ file, ...one }) => ({ ...one, name: `activity-worksheet-${file}.json`, words: WORDS[one.locale] }));

export const WORKSHEET_ACTIVITIES = Object.freeze(
  Object.fromEntries(
    SHEETS.map(({ name, title, description, locale, words, make }) => [
      name,
      { title, category: "worksheet", description, ...(locale === "en" ? { locale } : {}), settings: ONCE, fields: [paper(words.sheet, make(), REQUIRED), field("textarea", words.reply, REPLY)] },
    ])
  )
);

export const WORKSHEET_OUTPUTS = Object.freeze(Object.fromEntries(SHEETS.map(({ name, words }) => [name, [whole(words.sheet)]])));

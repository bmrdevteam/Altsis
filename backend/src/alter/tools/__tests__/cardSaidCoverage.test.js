/**
 * 쓰기 도구의 확인 카드가 영어 화면에서 「통째로 원문」이 되지 않게 지킨다(#2728 5번).
 *
 * 확인 카드의 요약·주석은 서버가 한국어로 만들고 옆에 종류와 값을 붙인다(core/say.js). 종류가 하나도 붙지 않은 글은
 * 다른 언어 화면이 옮기지 못해 원문을 펼쳐 보인다. 도구마다 대표 입력 하나에 `expectCardSaid(계획, "도구 이름")`을 두어
 * (도구별 시험 파일 안, helpers/cardSaid.js) 보이는 요약·주석에 종류가 붙었는지 보고, 이 시험은 그 검사가 쓰기 도구마다
 * 하나는 있는지 센다. 새 쓰기 도구를 만들면 그 도구의 시험에 대표 입력 검사를 더하거나, 아래 표에 까닭과 함께 적는다.
 */
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { cardSaid } from "./helpers/cardSaid.js";
import { say, sayJoin, sayParts } from "../../core/say.js";

const HERE = join(process.cwd(), "src/alter/tools/__tests__");
const DEFS = join(process.cwd(), "src/alter/tools/defs");

/** 대표 입력 검사를 두지 않은 쓰기 도구와 까닭. 검사가 생기면 여기서 지운다(남아 있으면 실패). */
const NOT_CHECKED = {};

const writeTools = () =>
  readdirSync(DEFS)
    .filter((file) => file.endsWith(".tool.js"))
    .map((file) => readFileSync(join(DEFS, file), "utf8"))
    .filter((text) => text.includes("needsConfirm: true"))
    .map((text) => text.match(/name: "([a-z_]+)"/)[1])
    .sort();

const checkedTools = () => {
  const found = new Set();
  for (const file of readdirSync(HERE).filter((name) => name.endsWith(".test.js"))) {
    for (const match of readFileSync(join(HERE, file), "utf8").matchAll(/expectCardSaid\(\w+, "([a-z_]+)"\)/g)) found.add(match[1]);
  }
  return found;
};

describe("확인 카드의 요약·주석에 종류가 붙었는지(영어 화면에서 통째로 원문이 되지 않게)", () => {
  test("쓰기 도구마다 대표 입력 검사가 하나는 있다(없으면 까닭을 표에 적는다)", () => {
    const tools = writeTools();
    const checked = checkedTools();
    expect(tools.length).toBeGreaterThan(35);
    expect(tools.filter((name) => !checked.has(name) && !NOT_CHECKED[name])).toEqual([]);
    // 검사가 생긴 도구·없어진 도구가 표에 남아 있지 않다
    expect(Object.keys(NOT_CHECKED).filter((name) => checked.has(name) || !tools.includes(name))).toEqual([]);
  });

  test("도우미: 표가 없으면 요약을, 표가 있으면 주석을 본다. 일부만 옮긴 글(more)은 붙은 것으로 센다", () => {
    const said = say("say.note.courseDeleted").text;
    expect(cardSaid({ summary: "그냥 한국어 글" })).toEqual({ table: false, summary: "plain", notes: [] });
    expect(cardSaid({ summary: said })).toEqual({ table: false, summary: "said", notes: [] });
    expect(cardSaid({ summary: sayJoin([said, " 종류가 없는 덧말"]) }).summary).toBe("said");
    expect(cardSaid({ summary: sayParts("도구가 만든 글", [null]) }).summary).toBe("plain"); // 옮긴 조각이 하나도 없으면 원문뿐이다
    expect(cardSaid({ summary: "표가 있으면 보이지 않는 요약", card: { fields: [{ label: "가", value: "나" }], note: "종류 없는 주석" } })).toEqual({ table: true, summary: "plain", notes: ["plain"] });
    expect(cardSaid({ summary: "x", card: [{ fields: [], note: said }, { fields: [] }] }).notes).toEqual(["said", "none"]);
  });
});

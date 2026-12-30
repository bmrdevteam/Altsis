/** 서버가 아는 스타일의 이름표가 화면의 스타일과 같은가. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { DECK_LOOKS, DOC_LOOKS, looksText, SITE_LOOKS } from "../../src/services/aiDrafts/kernel/index.js";

const screen = (file) => readFileSync(path.resolve(process.cwd(), "../frontend/src", file), "utf8");
/** 「export const X_IDS = [...]」의 이름들 */
const idsIn = (file) => /_IDS = \[([^\]]+)\]/.exec(screen(file))[1].match(/[a-z]+/g);

test("고를 수 있는 스타일이 화면과 같다", () => {
  const docs = idsIn("components/samples/looks.ts");
  expect(DOC_LOOKS.map(({ id }) => id)).toEqual(docs);
  expect(DECK_LOOKS.map(({ id }) => id)).toEqual([...docs, ...idsIn("components/samples/deckLooks.ts")]);
  expect(SITE_LOOKS.map(({ id }) => id)).toEqual([...docs, ...idsIn("components/samples/faces/index.ts")]);
});

test("부르는 이름이 화면의 이름과 같다", () => {
  const { look } = JSON.parse(screen("i18n/locales/ko/boards.json")).sample;
  for (const { id, name } of [...SITE_LOOKS, ...DECK_LOOKS]) expect(look[id]).toBe(name);
});

test("쓸 곳은 만드는 것마다 다르게 싣는다", () => {
  const lines = ["fits", "deck", "sheet"].map((use) => looksText(DOC_LOOKS, use).split("\n"));
  for (const [doc, deck, sheet] of DOC_LOOKS.map((_, at) => lines.map((each) => each[at]))) {
    expect(new Set([doc, deck, sheet]).size).toBe(3);
    expect(`${doc}${deck}${sheet}`).not.toContain("undefined");
  }
});

test("발표의 스타일은 저마다 쓸 곳이 다르고, 문서와 시트는 여섯에서만 고른다", () => {
  const lines = looksText(DECK_LOOKS, "deck").split("\n");
  expect(new Set(lines).size).toBe(DECK_LOOKS.length);
  expect(lines.join("")).not.toContain("undefined");
  expect(DOC_LOOKS).toHaveLength(6);
  expect(DECK_LOOKS.slice(0, 6)).toEqual([...DOC_LOOKS]);
});

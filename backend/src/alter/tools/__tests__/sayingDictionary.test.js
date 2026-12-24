/**
 * 서버의 표 한 곳에서 화면이 읽는 파일이 만들어지는지 지킨다.
 * - 문장 표(core/saying*.js) → 화면 사전의 say·read·think 갈래
 * - 낱말 표(core/panelWords.js) → 사전의 고정 이름 갈래와 화면 대응표(alterUi/serverWords.json)
 *
 * 문장·낱말을 더할 때 고치는 곳은 표의 한 줄이다(`{ ko, en }`, 영어가 수로 갈리면 `enOne`). 화면 파일은 `npm run sync-sayings`가 만들고
 * 저장소에 함께 커밋한다 — 프런트는 따로 빌드되어 backend/를 읽지 않는다. 표만 고치고 다시 만들지 않으면 여기서 떨어진다.
 */
import { PANEL_WORD_ROOTS, PANEL_WORDS } from "../../core/panelWords.js";
import { SAYING_TABLE, SAYINGS } from "../../core/sayings.js";
import { SAYING_ROOTS, koOf, sayingDictionary } from "../../core/sayingTable.js";
import { SYNC_HINT, syncStates, syncedLocaleText, syncedWordsText } from "../../../../scripts/lib/sayingLocales.js";

const varsOf = (text) => [...String(text).matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]).sort();
const HANGUL = /\p{Script=Hangul}/u;

describe("문장 표의 꼴", () => {
  test("줄마다 ko·en이 있고, en에는 한글이 없으며 값 이름이 ko와 같다(enOne도)", () => {
    const bad = [];
    for (const [key, one] of Object.entries(SAYING_TABLE)) {
      const extra = Object.keys(one).filter((name) => !["ko", "en", "enOne"].includes(name));
      if (typeof one.ko !== "string" || typeof one.en !== "string" || extra.length) bad.push(`${key}: 꼴`);
      for (const text of [one.en, ...(one.enOne === undefined ? [] : [one.enOne])]) {
        if (HANGUL.test(text)) bad.push(`${key}: 영어 글에 한글`);
        if (String(varsOf(text)) !== String(varsOf(one.ko))) bad.push(`${key}: 값 이름이 ko와 다름`);
      }
      if (one.enOne !== undefined && !varsOf(one.ko).includes("n")) bad.push(`${key}: enOne은 {{n}}이 있는 줄에만`);
    }
    expect(bad).toEqual([]);
    expect(Object.keys(SAYING_TABLE).length).toBeGreaterThan(900);
  });

  test("서버가 쓰는 틀(SAYINGS)은 표의 ko 그대로이고, 표의 열쇠는 사전의 세 갈래 안에 있다", () => {
    expect(SAYINGS).toEqual(koOf(SAYING_TABLE));
    expect([...new Set(Object.keys(SAYING_TABLE).map((key) => key.split(".")[0]))].sort()).toEqual([...SAYING_ROOTS].sort());
  });

  test("enOne이 있는 줄은 …One·…Many 짝을 함께 낸다(한국어는 세 키가 같은 글자)", () => {
    const made = sayingDictionary({ "say.x.items": { ko: "{{n}}개", en: "{{n}} items", enOne: "{{n}} item" }, "say.x.plain": { ko: "가", en: "A" } });
    expect(made.ko).toEqual({ "say.x.items": "{{n}}개", "say.x.itemsOne": "{{n}}개", "say.x.itemsMany": "{{n}}개", "say.x.plain": "가" });
    expect(made.en).toEqual({ "say.x.items": "{{n}} items", "say.x.itemsOne": "{{n}} item", "say.x.itemsMany": "{{n}} items", "say.x.plain": "A" });
    expect(() => sayingDictionary({ "say.a": { ko: "{{n}}", en: "{{n}}", enOne: "{{n}}" }, "say.aOne": { ko: "가", en: "A" } })).toThrow("겹칩니다");
    expect(() => sayingDictionary({ "say.a": { ko: "가" } })).toThrow("ko·en");
    expect(() => sayingDictionary({ "confirm.a": { ko: "가", en: "A" } })).toThrow("맡지 않는");
  });
});

describe("낱말 표의 꼴", () => {
  test("줄마다 ko·en이 있고 en에는 한글이 없으며, 묶음마다 사전 갈래가 정해져 있다", () => {
    const bad = [];
    for (const [group, rows] of Object.entries(PANEL_WORDS)) {
      if (!PANEL_WORD_ROOTS[group]) bad.push(`${group}: 갈래 없음`);
      for (const [key, one] of Object.entries(rows)) {
        if (typeof one.ko !== "string" || typeof one.en !== "string" || !HANGUL.test(one.ko) || HANGUL.test(one.en)) bad.push(`${group}.${key}`);
        if (String(varsOf(one.en)) !== String(varsOf(one.ko))) bad.push(`${group}.${key}: 값 이름`);
      }
    }
    expect(bad).toEqual([]);
    expect(Object.keys(PANEL_WORDS).sort()).toEqual(Object.keys(PANEL_WORD_ROOTS).sort());
  });

  test("대응표 만들기: 서버 글 → 사전 키. 있는 줄은 제자리, 새 줄은 묶음 끝, 표에서 뺀 줄은 사라지고 다른 묶음은 그대로다", () => {
    const before = `${JSON.stringify({ _note: "가", confirmLabel: { 제목: "title", 빠질것: "gone" }, setupCount: [] }, null, 2)}\n`;
    const made = JSON.parse(syncedWordsText(before, { confirmLabel: { body: { ko: "본문", en: "Body" }, title: { ko: "제목", en: "Title" } } }));
    expect(JSON.stringify(made)).toBe(JSON.stringify({ _note: "가", confirmLabel: { 제목: "title", 본문: "body" }, setupCount: [] }));
    expect(() => syncedWordsText(before, { confirmLabel: { a: { ko: "제목", en: "A" }, b: { ko: "제목", en: "B" } } })).toThrow("두 번");
    expect(() => syncedWordsText(before, { nope: { a: { ko: "가", en: "A" } } })).toThrow("모르는 낱말 묶음");
  });
});

describe("화면 파일은 표에서 만든 것과 같다", () => {
  test("ko·en 사전의 맡은 갈래와 대응표가 표와 어긋나지 않는다(바이트까지)", () => {
    const states = syncStates(process.cwd());
    expect(states.map((state) => state.name)).toEqual(["ko", "en", "words"]);
    for (const { name, now, next } of states) {
      expect([SYNC_HINT, name, JSON.parse(now)]).toEqual([SYNC_HINT, name, JSON.parse(next)]);
      expect(now === next ? "" : `${SYNC_HINT} (${name})`).toBe("");
    }
  });

  test("만들기는 표가 맡는 갈래만 바꾼다: 있는 키는 제자리, 새 키는 갈래 끝, 표에서 뺀 키는 사라진다", () => {
    const before = `${JSON.stringify({ card: { run: "실행" }, say: { note: { b: "옛 글", gone: "빠질 글" }, title: { old: "빠질 갈래" } }, read: {}, think: {} }, null, 2)}\n`;
    const table = { "say.note.b": { ko: "나", en: "B" }, "say.note.a": { ko: "가", en: "A" }, "read.rows": { ko: "{{n}}줄", en: "{{n}} rows", enOne: "{{n}} row" } };
    const ko = JSON.parse(syncedLocaleText(before, "ko", table, {}));
    expect(JSON.stringify(ko)).toBe(JSON.stringify({ card: { run: "실행" }, say: { note: { b: "나", a: "가" } }, read: { rows: "{{n}}줄", rowsOne: "{{n}}줄", rowsMany: "{{n}}줄" }, think: {} }));
    const words = { confirmLabel: { title: { ko: "제목", en: "Title" } } };
    expect(JSON.parse(syncedLocaleText(before, "en", table, words)).confirm).toEqual({ label: { title: "Title" } });
    expect(JSON.parse(syncedLocaleText(before, "ko", table, words)).card).toEqual({ run: "실행" });
    expect(JSON.parse(syncedLocaleText(before, "en", table, {})).read).toEqual({ rows: "{{n}} rows", rowsOne: "{{n}} row", rowsMany: "{{n}} rows" });
    expect(() => syncedLocaleText(before, "ko", { "say.note": { ko: "가", en: "A" }, "say.note.a": { ko: "가", en: "A" } })).toThrow("갈래와 겹칩니다");
  });
});

/**
 * 견본 스타일로 만드는 시트(sheet-draft의 pages): 열 이름으로 적은 수식을 주소로, 스타일 고르기, 갈아입히기.
 */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeSheetDraftSkill } from "../../src/services/aiDrafts/skills/sheet/index.js";
import { readSheetPages } from "../../src/services/aiDrafts/skills/sheet/pages.js";
import { sourceDraftTurn, sourceDraftDone } from "../../src/alter/skills/sourceDrafts.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const BOOK = {
  name: "장부", title: "동아리 장부", sub: "쓴 날 바로 적습니다",
  figures: [{ label: "남은 돈", value: "=SUM([수입])-SUM([지출])", kind: "money" }],
  columns: [
    { label: "날짜", kind: "center" },
    { label: "수입", kind: "money", total: "sum" },
    { label: "지출", kind: "money", total: "sum" },
    { label: "잔액", kind: "money", formula: "=SUM([^수입])-SUM([^지출])" },
  ],
  rows: [["2026-12-01", "50,000", "", ""]],
  blank: 2,
};
const BLANK = { active: "시트1", selection: "", sheets: [{ name: "시트1", range: "" }], rows: [] };
const FULL = { active: "장부", selection: "", sheets: [{ name: "장부", range: "B2:E9" }], rows: [{ n: 5, cells: ["", "날짜", "수입"] }], wears: "ink" };
const read = (pages, where = { place: "here", names: [] }) => readSheetPages({ title: "장부", look: "ink", pages }, where);
const answer = (extra) => JSON.stringify({ title: "동아리 장부", look: "ink", pages: [BOOK], check: [], say: "", ...extra });
const run = (context = {}, message = "동아리 장부를 만들어 줘. 12월 1일에 50000원이 들어왔어") =>
  executeSheetDraftSkill(
    { academyId: "test", user: { _id: "u1", userId: "teacher01" }, academy: academy(), season: null, school: null, context: { sheetLook: "auto", sheetView: BLANK, ...context }, message },
    { people: async () => [], timeZone: async () => "Asia/Seoul" }
  );
const sent = (at = 0) => fakeProvider.userText(at);

beforeEach(() => fakeProvider.reset());

test("열 이름으로 적은 수식을 견본의 자리에 맞는 주소로 바꾸고, 빈 줄의 잔액은 비워 둔다", () => {
  const { ops, problems } = read([BOOK]);
  expect(problems).toEqual([]);
  expect(ops[0]).toEqual({ op: "rename", name: "장부" });
  const { page } = ops[1];
  expect(page.figures[0].value).toBe("=SUM(C$9:C$11)-SUM(D$9:D$11)");
  expect(page.rows).toEqual([
    ["2026-12-01", 50000, null, '=IF(COUNT(C9,D9)=0,"",SUM(C$9:C9)-SUM(D$9:D9))'],
    [null, null, null, '=IF(COUNT(C10,D10)=0,"",SUM(C$9:C10)-SUM(D$9:D10))'],
    [null, null, null, '=IF(COUNT(C11,D11)=0,"",SUM(C$9:C11)-SUM(D$9:D11))'],
  ]);
  expect(page.total).toEqual(["합계", "=SUM(C$9:C$11)", "=SUM(D$9:D$11)", null]);
});

test("합계 줄 아래에 평균 줄을 하나 더 둘 수 있고, 하나뿐이면 합계 줄 자리에 놓는다(2026-12-29 ch-24b)", () => {
  const page = (extra, first = { total2: "반 평균" }) =>
    read([{ name: "기록", title: "기록", columns: [{ label: "이름", ...first }, { label: "1주", kind: "number", ...extra }], rows: [["가", 97], ["나", 64]] }]).ops[1].page;
  expect(page({ total: "sum", total2: "average" })).toMatchObject({ total: ["합계", "=SUM(C$6:C$7)"], total2: ["반 평균", "=AVERAGE(C$6:C$7)"] });
  const alone = page({ total2: "average" });
  expect(alone.total).toEqual(["반 평균", "=AVERAGE(C$6:C$7)"]);
  expect(alone.total2).toBeUndefined();
  expect(page({ total: "sum" }).total2).toBeUndefined();
});

test("표 끝줄의 이름은 거기서 하는 셈을 따른다(2026-12-27: 평균만 있는 줄이 「합계」였다)", () => {
  const named = (...totals) => {
    const columns = [{ label: "모둠" }, ...totals.map((total, n) => ({ label: `빛 ${n}`, kind: "number", total }))];
    return read([{ name: "기록", title: "기록", columns, rows: [["1모둠", ...totals.map(() => 3)]] }]).ops[1].page.total[0];
  };
  expect(named("average", "average")).toBe("평균");
  expect(named("sum", "=SUM([빛 0])/2")).toBe("합계");
  expect(named("sum", "average")).toBe("전체");
});

test("다른 시트의 열과 이어진 열을 가리키고, 이름이 겹치면 번호를 붙인다", () => {
  const scores = { name: "점수", title: "점수", columns: [{ label: "이름" }, { label: "국어", kind: "number" }, { label: "수학", kind: "number" }, { label: "평균", kind: "number", formula: "=AVERAGE([@국어]:[@수학])" }], rows: [["사람1", 80, 90, ""], ["사람2", 70, 60, ""]] };
  const sum = { name: "모아 보기", title: "모아 보기", columns: [{ label: "과목" }, { label: "평균", kind: "number" }], rows: [["국어", "=AVERAGE('점수'![국어])"], ["모두", "=AVERAGE(점수![국어],점수![수학])"]] };
  const { ops, problems } = read([scores, sum], { place: "new", names: ["모아 보기"] });
  expect(problems).toEqual([]);
  expect(ops.map(({ op, name }) => [op, name])).toEqual([["sheet", "점수"], ["page", undefined], ["sheet", "모아 보기 2"], ["page", undefined]]);
  expect(ops[1].page.rows[0][3]).toBe("=AVERAGE(C6:D6)");
  expect(ops[3].page.rows.map((row) => row[1])).toEqual(["=AVERAGE('점수'!C$6:C$7)", "=AVERAGE('점수'!C$6:C$7,'점수'!D$6:D$7)"]);
});

test.each([
  ["없는 열", { formula: "=[@없는 것]*2" }, "「없는 것」 열이 없습니다"],
  ["칸 주소", { formula: "=B6*2" }, "열 이름"],
  ["모르는 함수", { formula: "=XLOOKUP([@날짜],[날짜],[날짜])" }, "XLOOKUP"],
  ["합계 줄의 [@열]", { total: "=[@날짜]" }, "표 안에서만"],
])("%s은 걸린다", (_name, column, why) => {
  const { problems, ops } = read([{ ...BOOK, figures: [], columns: [{ label: "날짜" }, { label: "값", kind: "number", ...column }] }]);
  expect(problems.join(" ")).toContain(why);
  expect(ops).toHaveLength(2);
});

test("나눗셈은 적지 않은 줄이 있을 때만 빈 칸으로 감싼다", () => {
  const rate = (rows, blank) => read([{ name: "비율", title: "비율", columns: [{ label: "온 날", kind: "number" }, { label: "모두", kind: "number" }, { label: "비율", kind: "percent", formula: "=[@온 날]/[@모두]" }], rows, blank }]).ops[1].page.rows[0][2];
  expect(rate([[1, 2, ""]], 0)).toBe("=B6/C6");
  expect(rate([[1, 2, ""]], 3)).toBe('=IFERROR(B6/C6,"")');
});

test("빈 시트에는 스타일을 골라 새로 만들고, 고른 스타일이 AI의 답보다 앞선다", async () => {
  fakeProvider.reply(answer());
  const made = await run();
  expect(sent()).toContain("- indigo");
  expect(made.draft).toMatchObject({ kind: "sheet", place: "here", fresh: true, dress: "ink" });
  expect(made.draft.numbers).toEqual([]);
  fakeProvider.reset();
  fakeProvider.reply(answer());
  expect((await run({ sheetLook: "grid" })).draft.dress).toBe("grid");
  expect(sent()).toContain('look은 "grid"');
});

test("스타일 없이 만들기로 하면 하던 대로 만든다", async () => {
  fakeProvider.reply(JSON.stringify({ title: "장부", ops: [{ op: "set", at: "A1", rows: [["날짜"]], look: "table" }], check: [], say: "" }));
  const { draft } = await run({ sheetLook: "plain" });
  expect(draft.ops[0].op).toBe("set");
  expect(draft.dress).toBeUndefined();
});

test("걸리면 까닭을 붙여 한 번 다시 받는다", async () => {
  fakeProvider.reply(answer({ pages: [{ ...BOOK, figures: [{ label: "남은 돈", value: "=SUM([예산])" }] }] }));
  fakeProvider.reply(answer());
  const { draft } = await run();
  expect(sent(1)).toContain("「예산」 열이 없습니다");
  expect(draft.skipped).toEqual([]);
});

test("스타일을 입은 시트는 하던 대로 고치고, 스타일을 바꾸라는 말이면 할 일이 없어도 갈아입힌다", async () => {
  fakeProvider.reply(JSON.stringify({ title: "장부 스타일 변경", ops: [], look: "apricot", check: [], say: "바꾸었습니다" }));
  const { draft } = await run({ sheetView: FULL }, "살구 스타일로 바꿔 줘");
  expect(sent()).toContain("ink (먹) 스타일입니다");
  expect(draft).toMatchObject({ dress: "apricot", restyle: true, ops: [] });
  expect(draft.title).not.toContain("변경"); // 모양만 바꾼 시트의 이름은 그대로다
  expect(draft.fresh).toBeUndefined();
  fakeProvider.reset();
  fakeProvider.reply(JSON.stringify({ title: "", ops: [], look: "", check: [], say: "50000원입니다." }));
  expect(await run({ sheetView: FULL }, "남은 돈이 얼마야?")).toMatchObject({ text: "50000원입니다.", draft: null });
});

test("챗봇이 다른 화면에서 만들 때도 스타일을 입히고, 담긴 열의 이름을 답에 준다", async () => {
  const turn = sourceDraftTurn({ skillId: "sheet-draft" }, { pageType: "general" });
  expect(turn.page.sheetLook).toBe("auto");
  expect(sourceDraftTurn({ skillId: "deck-draft" }, { deckLook: "ink" }).page.deckLook).toBe("ink");
  fakeProvider.reply(answer());
  expect(sourceDraftDone(turn, await run()).note).toContain("날짜, 수입, 지출, 잔액");
});

test("읽을 수 없는 답이면 같은 부탁으로 한 번 더 받는다(전에는 바로 오류로 끝났다)", async () => {
  fakeProvider.reply('{"title": "장부", "pages": [');
  fakeProvider.reply(answer());
  const out = await run();
  expect(out.draft.title).toBe("동아리 장부");
  expect(sent(1)).toBe(sent(0));
});

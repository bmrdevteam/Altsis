/**
 * 시트 초안(sheet-draft): 명령 읽기와 수식 검사, 한 번 다시 받기, 이름 가리기, 물음에 답하기.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { readSheetDraft, unknownNumbers } from "../../src/services/aiDrafts/skills/sheet/contract.js";
import { formulaProblem } from "../../src/services/aiDrafts/skills/sheet/formula.js";
import { executeSheetDraftSkill } from "../../src/services/aiDrafts/skills/sheet/index.js";
import { readView, viewText } from "../../src/services/aiDrafts/skills/sheet/view.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const VIEW = {
  active: "1학기", selection: "D2",
  sheets: [{ name: "1학기", range: "A1:E3" }, { name: "명단", range: "A1:B30" }],
  rows: [
    { n: 1, cells: ["항목", "단가", "수량", "예산", "쓴 돈"] },
    { n: 2, cells: ["공책", "1200", "30", "=B2*C2 → 36000", "35000"] },
    { n: 3, cells: ["간식", "2000", "20", "=B3*C3 → 40000", "44000"] },
  ],
};
const LEFT = { op: "fill", range: "F2:F3", formula: "=D2-E2" };
const answer = (ops, extra = {}) => JSON.stringify({ title: "동아리 예산", ops, check: [], say: "", ...extra });
const run = (context = {}, message = "남은 돈을 넣어 줘", deps = {}) =>
  executeSheetDraftSkill(
    { academyId: "test", user: { _id: "u1", userId: "teacher01" }, academy: academy(), season: null, school: null, context: { sheetView: VIEW, ...context }, message },
    { people: async () => [], timeZone: async () => "Asia/Seoul", ...deps }
  );
const sent = (at = 0) => JSON.stringify(fakeProvider.calls[at]);

beforeEach(() => fakeProvider.reset());

describe("수식 검사", () => {
  const F2 = { row: 1, column: 5 };
  test.each([
    ["=D2-E2", null],
    ["=SUM(D2:E2)", null],
    ['=IF(D2="합계 (전체","",D2)', null],
    ["='2학기'!F2+명단!F2", null],
    ["=LOG10(D2)", null],
    ["=SUM(D2:E2", "괄호"],
    ["=XLOOKUP(A2,A:A,B:B)", "XLOOKUP"],
    ["=합계(D2:E2)", "합계"],
    ["=SUM(A2:F2)", "자기 칸"],
    ["=SUM(F:F)", "자기 칸"],
    ["=$F$2*2", "자기 칸"],
  ])("%s", (formula, reason) => {
    const problem = formulaProblem(formula, F2);
    if (reason) expect(problem).toContain(reason);
    else expect(problem).toBeNull();
  });

  test("옮겨 채운 끝 칸에서 자기를 가리키는 것도 찾는다", () => {
    expect(readSheetDraft({ ops: [{ op: "fill", range: "F2:F9", formula: "=SUM(D2:E2)" }] }).problems).toHaveLength(0);
    expect(readSheetDraft({ ops: [{ op: "fill", range: "F2:F9", formula: "=$F$9+D2" }] }).problems[0]).toContain("자기 칸");
  });
});

describe("적을 칸을 비워 둔 표", () => {
  const formulas = (rows, more = []) => {
    const { ops } = readSheetDraft({ ops: [{ op: "set", at: "A1", rows }, ...more] });
    return ops.flatMap((op) => (op.op === "fill" ? [op.formula] : op.rows.flat().filter((value) => String(value).startsWith("="))));
  };

  test("평균처럼 빈 칸에서 오류가 되는 수식만 빈 칸으로 보이게 감싼다", () => {
    expect(
      formulas([["모둠", "강", "약", "평균", "합계"], ["1모둠", "", "", "=AVERAGE(B2:C2)", "=SUM(B2:C2)"]], [{ op: "fill", range: "F2:F2", formula: "=RANK(D2,$D$2:$D$2)" }])
    ).toEqual(['=IFERROR(AVERAGE(B2:C2),"")', "=SUM(B2:C2)", '=IFERROR(RANK(D2,$D$2:$D$2),"")']);
    expect(formulas([["가", "나"], ["", '=IFERROR(AVERAGE(A2:A2),0)']])).toEqual(["=IFERROR(AVERAGE(A2:A2),0)"]);
  });

  test("값이 다 있는 표의 수식은 그대로 둔다", () => {
    expect(formulas([["모둠", "점수", "평균"], ["1모둠", 8, "=AVERAGE(B2:B2)"]])).toEqual(["=AVERAGE(B2:B2)"]);
  });
});

describe("명령 읽기", () => {
  test("아는 명령만, 아는 값만 남긴다", () => {
    const { ops, problems } = readSheetDraft({
      ops: [
        { op: "set", at: "a1", rows: [["항목", "수량"], ["공책", 30, null], ["합계", "=SUM(B2:B2)"]], look: "table", total: true, script: "x" },
        { op: "format", range: "$B$2:B3", number: "#,##0", bg: "red", bold: true },
        { op: "sort", range: "A2:E9", by: [{ column: "d", desc: true }] },
        { op: "insertColumns", at: "C" },
        { op: "sheet", name: "2/학기" },
      ],
    });
    expect(problems).toEqual([]);
    expect(ops).toEqual([
      { op: "set", at: "A1", rows: [["항목", "수량"], ["공책", 30, null], ["합계", "=SUM(B2:B2)"]], look: "table", total: true },
      { op: "format", range: "B2:B3", number: "#,##0", bold: true },
      { op: "sort", range: "A2:E9", by: [{ column: "D", desc: true }] },
      { op: "insertColumns", at: "C", count: 1 },
      { op: "sheet", name: "2 학기" },
    ]);
  });

  test("범위 밖 정렬, 모르는 명령, 가려진 값은 걸린다", () => {
    const { ops, problems, broken } = readSheetDraft({
      ops: [{ op: "sort", range: "A2:B9", by: [{ column: "D" }] }, { op: "chart" }, { op: "set", at: "A1", rows: [["[연락처]"]] }, { op: "clear", range: "A1:XFD99999" }],
    });
    expect(ops).toEqual([]);
    expect(problems).toHaveLength(4);
    expect(broken).toBe(true);
  });

  test("요청과 시트에 없는 수를 짚는다. 이어지는 번호는 뺀다", () => {
    const ops = [{ op: "set", at: "A1", rows: [[11, 1200], [12, 777], [13, 5]] }];
    expect(unknownNumbers(ops, "11번부터, 1,200원")).toEqual([{ at: "A1", numbers: [777] }]);
  });
});

test("지금 시트는 주소를 붙여 보내고, 줄인 줄과 전화번호를 알린다", () => {
  const text = viewText(readView({ ...VIEW, rows: [...VIEW.rows, { n: 40, cells: ["합계", "010-1234-5678"] }] }));
  expect(text).toContain("열린 시트: 「1학기」 A1:E3, 고른 칸 D2\n다른 시트: 「명단」 A1:B30");
  expect(text).toContain("\n2\t공책\t1200\t30\t=B2*C2 → 36000\t35000\n");
  expect(text).toContain("… 4~39줄 생략 …\n40\t합계\t[연락처]");
});

test("명령을 한 번에 받아 초안으로 돌려준다", async () => {
  fakeProvider.reply(answer([LEFT, { op: "set", at: "F1", rows: [["남은 돈"]] }], { check: ["간식이 예산을 넘었습니다"] }));
  const out = await run();
  expect(fakeProvider.calls).toHaveLength(1);
  expect(out.draft.fresh).toBeUndefined();
  expect(out).toMatchObject({ skill: "sheet-draft", draft: { kind: "sheet", place: "here", title: "동아리 예산", ops: [LEFT, { op: "set" }], checks: ["간식이 예산을 넘었습니다"], skipped: [], numbers: [] } });
});

test("걸리면 까닭을 붙여 한 번 다시 받고, 또 걸린 것은 빼고 알린다", async () => {
  const wrong = { op: "fill", range: "D4", formula: "=SUM(D2:D4)" };
  fakeProvider.reply(answer([LEFT, wrong]));
  fakeProvider.reply(answer([LEFT, wrong]));
  const out = await run();
  expect(fakeProvider.calls).toHaveLength(2);
  expect(sent(1)).toContain("자기 칸을 셈에 넣었습니다");
  expect(out.draft.ops).toEqual([LEFT]);
  expect(out.draft.skipped).toHaveLength(1);
});

test("줄을 넣는 명령이 끝내 걸리면 나머지도 넣지 않는다", async () => {
  const wrong = answer([{ op: "insertRows", at: "둘째" }, LEFT]);
  fakeProvider.reply(wrong);
  fakeProvider.reply(wrong);
  await expect(run()).rejects.toMatchObject({ code: "AI_EMPTY_RESPONSE" });
});

test("학원 사람의 이름은 바꿔 보내고 답에서 되돌린다", async () => {
  const people = async () => [{ name: "김하늘", userId: "sky01", role: "" }];
  const rows = [{ n: 1, cells: ["이름", "점수"] }, { n: 2, cells: ["김하늘", "90"] }];
  fakeProvider.reply(answer([{ op: "set", at: "C2", rows: [["사람1 확인"]] }]));
  const out = await run({ sheetView: { ...VIEW, rows } }, "김하늘 옆에 확인이라고 적어 줘", { people });
  expect(sent()).not.toContain("김하늘");
  expect(sent()).toContain("사람1");
  expect(out.draft.ops[0].rows).toEqual([["김하늘 확인"]]);
});

test("새 시트에 만들기로 하면 시트부터 연다", async () => {
  fakeProvider.reply(answer([{ op: "set", at: "A1", rows: [["항목"]] }]));
  const out = await run({ sheetPlace: "new" });
  expect(out.draft.ops[0]).toEqual({ op: "sheet", name: "동아리 예산" });
  expect(out.text).toBe("「동아리 예산」 시트를 만들었습니다.");
  expect(out.draft.fresh).toBe(true);
});

test("있던 시트를 고쳤으면 고쳤다고 답한다", async () => {
  fakeProvider.reply(answer([LEFT]));
  expect((await run()).text).toBe("시트를 고쳤습니다.");
});

test("물음이면 글로만 답한다", async () => {
  fakeProvider.reply(answer([], { say: "간식이 4,000원 넘었습니다." }));
  const out = await run({}, "예산을 넘은 것이 있어?");
  expect(out).toMatchObject({ text: "간식이 4,000원 넘었습니다.", draft: null });
});

test("시트 화면이 열려 있지 않아도 새 시트를 만들고, 옮겨 넣을 수 있다고 알린다", async () => {
  fakeProvider.reply(answer([{ op: "set", at: "A1", rows: [["항목"]] }]));
  const out = await run({ sheetView: undefined });
  expect(out.draft).toMatchObject({ kind: "sheet", place: "here", fresh: true });
});

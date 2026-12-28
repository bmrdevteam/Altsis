import { figureValues, sameEveryRow, unpricedRows } from "../../src/services/aiDrafts/skills/sheet/calc.js";
import { readSheetPages } from "../../src/services/aiDrafts/skills/sheet/pages.js";

const book = (snack) =>
  readSheetPages(
    {
      title: "4월 회비 장부",
      pages: [
        {
          name: "4월", title: "4월 회비 장부", blank: 3,
          figures: [
            { label: "지출 합계(원)", kind: "money", value: "=SUM([지출])" },
            { label: "남은 돈(원)", kind: "money", value: "=SUM([수입])-SUM([지출])" },
          ],
          columns: [
            { label: "내용", kind: "text" }, { label: "인원", kind: "number" }, { label: "단가", kind: "money" },
            { label: "수입", kind: "money", total: "sum" }, { label: "지출", kind: "money", total: "sum" },
          ],
          rows: [["이월금", "", "", 79000, ""], ["배낭 덮개", "", "", "", 32000], ["간식", 26, 1200, "", snack]],
        },
      ],
    },
    { place: "here", names: [] }
  );
const pagesIn = ({ ops }) => ops.flatMap(({ page }) => (page ? [page] : []));

describe("시트 요약 칸의 값", () => {
  test("줄 수식까지 셈해 답에 적을 값을 준다", () => {
    const draft = book("=[@인원]*[@단가]");
    expect(draft.problems).toEqual([]);
    expect(figureValues(pagesIn(draft))).toEqual(["지출 합계 63,200원", "남은 돈 15,800원"]);
  });

  test("인원과 단가만 있고 금액이 빈 줄을 알린다", () => {
    expect(book("").problems).toEqual([expect.stringContaining("간식")]);
    expect(book(31200).problems).toEqual([]);
  });

  const page = (value, rows = [["가", 10], ["나", 30]]) => [{ name: "표", figures: [{ label: "값", kind: "number", value }], columns: [{ label: "이름", kind: "text" }, { label: "점수", kind: "number" }], rows }];
  test.each([
    ["=AVERAGE(C$9:C$10)", ["값 20"]],
    ['=IFERROR(C9/0,"")', []],
    ['=IF(COUNTA(C$9:C$10)=0,"",ROUND(SUM(C$9:C$10)/3,1))', ["값 13.3"]],
    ['=COUNTIF(C$9:C$10,">=30")', ["값 1"]],
    ['=SUMIF(B$9:B$10,"나",C$9:C$10)+2*(1-3)', ["값 26"]],
    ["=STDEV(C$9:C$10)", []],
    ["='다른 시트'!C9", []],
  ])("%s", (value, expected) => expect(figureValues(page(value))).toEqual(expected));

  test("아직 빈 표의 합계 0은 말하지 않는다", () => {
    expect(figureValues(page("=SUM(C$9:C$10)", [["가", null], ["나", null]]))).toEqual([]);
  });

  test("서로를 가리키는 칸은 셈하지 않는다", () => {
    expect(figureValues(page("=C9", [["가", "=C10"], ["나", "=C9"]]))).toEqual([]);
    expect(unpricedRows(page("=C9"))).toEqual([]);
  });

  test("줄 합계가 표 전체를 더하면 알리고, 그 줄만 더하면 두지 않는다", () => {
    const sums = (formula) =>
      readSheetPages(
        { title: "횟수", pages: [{ name: "횟수", title: "횟수", columns: [{ label: "이름", kind: "text" }, { label: "1주", kind: "number" }, { label: "2주", kind: "number" }, { label: "합계", kind: "number", formula }], rows: [["가", 1, 2, ""], ["나", 3, 4, ""]] }] },
        { place: "here", names: [] }
      );
    expect(sums("=SUM([1주]:[2주])").problems).toEqual([expect.stringContaining("합계")]);
    const right = sums("=SUM([@1주]:[@2주])");
    expect(right.problems).toEqual([]);
    expect(sameEveryRow(pagesIn(right))).toEqual([]);
  });
});

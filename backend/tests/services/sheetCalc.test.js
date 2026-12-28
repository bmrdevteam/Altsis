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

describe("빈 줄과 겹친 셈", () => {
  const where = { place: "here", names: [] };
  const score = (formula, rows, blank) => readSheetPages({ title: "기록", pages: [{ name: "기록", title: "기록", blank, figures: [{ label: "합계 평균", value: "=AVERAGE([합계])" }], columns: [{ label: "이름" }, { label: "1주", kind: "number" }, { label: "2주", kind: "number" }, { label: "합계", kind: "number", formula }], rows }] }, where).ops.find(({ page }) => page).page;

  test("아직 적지 않은 줄의 합계는 비워 두어 평균에 섞이지 않는다", () => {
    const page = score("=SUM([@1주]:[@2주])", [["가", 10, 20, ""], ["나", 30, 40, ""]], 5);
    expect(page.rows[0][3]).toBe('=IF(COUNT(C9:D9)=0,"",SUM(C9:D9))');
    expect(figureValues([page])).toEqual(["합계 평균 50"]);
    expect(score("=[@1주]+[@2주]", [["가", 10, 20, ""]], 5).rows[0][3]).toBe('=IF(COUNT(C9,D9)=0,"",IFERROR(C9+D9,""))');
  });

  test("다 찬 표와 글을 세는 수식은 그대로 둔다", () => {
    expect(score("=SUM([@1주]:[@2주])", [["가", 10, 20, ""]], 0).rows[0][3]).toBe("=SUM(C9:D9)");
    expect(score('=COUNTIF([@1주]:[@2주],"결석")', [["가", "결석", "", ""]], 5).rows[0][3]).toBe('=COUNTIF(C9:D9,"결석")');
  });

  const book = (out, rows) => readSheetPages({ title: "장부", pages: [{ name: "장부", title: "장부", figures: [{ label: "남은 돈", kind: "money", value: "=SUM([수입])-SUM([지출])" }], columns: [{ label: "항목" }, { label: "수량", kind: "number" }, { label: "단가", kind: "money" }, { label: "수입", kind: "money", formula: "=[@수량]*[@단가]" }, { label: "지출", kind: "money", ...out }], rows }] }, where).problems.join(" ");

  test("수입과 지출이 같은 값을 셈하면 걸리고, 한쪽만 적었으면 두지 않는다", () => {
    expect(book({ formula: "=[@수량]*[@단가]" }, [["이월금", 1, 79000, "", ""]])).toContain("「수입」과 「지출」 열이 같은 줄에서 같은 값을");
    expect(book({}, [["이월금", 1, 79000, "", null], ["간식", null, null, "", 31200]])).not.toContain("두 번");
  });
});

import { namedPages, priorSheetText } from "../../src/services/aiDrafts/skills/sheet/named.js";
import { readSheetPages } from "../../src/services/aiDrafts/skills/sheet/pages.js";

const where = { place: "here", names: [] };
const RAW = {
  title: "줄넘기", look: "ink",
  pages: [
    {
      name: "기록", title: "줄넘기 기록", sub: "", blank: 2,
      figures: [{ label: "반 평균", kind: "number", value: "=AVERAGE([평균])" }],
      columns: [
        { label: "이름", kind: "text", total: "반 평균", total2: "합계" }, { label: "1주", kind: "number", total: "average", total2: "sum" }, { label: "2주", kind: "number", total: "=MAX([1주]:[2주])" },
        { label: "합계", kind: "number", formula: "=SUM([@1주]:[@2주])" }, { label: "평균", kind: "number", formula: "=[@합계]/2" },
        { label: "순위", kind: "number", formula: "=RANK([@평균],[평균])" }, { label: "누적", kind: "number", formula: "=SUM([^합계])" },
      ],
      rows: [["가", 120, 118, "", "", "", ""], ["나", 97, 103, "", "", "", ""]],
    },
    { name: "모아 보기", title: "모아 보기", sub: "", columns: [{ label: "셈", kind: "text" }, { label: "값", kind: "number" }], rows: [["가장 큰 합계", "=MAX('기록'![합계])"], ["B6 칸", '=IF([@셈]="B6",1,0)']] },
  ],
};

test("열 이름으로 되돌린 시트를 다시 놓으면 처음과 같다", () => {
  const first = readSheetPages(RAW, where);
  expect(first.problems).toEqual([]);
  const named = namedPages(first.ops);
  expect(named[0].columns.find(({ label }) => label === "순위").formula).toContain("[@평균],[평균]");
  expect(named[0].columns[0]).toMatchObject({ total: "반 평균", total2: "합계" });
  expect(named[0]).toMatchObject({ blank: 2, rows: [["가", 120, 118, "", "", "", ""], ["나", 97, 103, "", "", "", ""]] });
  expect(readSheetPages({ ...RAW, pages: named }, where).ops).toEqual(first.ops);
});

test("이름으로 옮기지 못하는 칸이 있으면 놓인 그대로 싣는다", () => {
  const ops = [{ op: "page", page: { name: "표", title: "표", columns: [{ label: "값", kind: "number" }], rows: [[1], ["=B6*2"]] } }];
  expect(namedPages(ops)).toBeNull();
  expect(priorSheetText({ title: "표", ops })).toContain("=B6*2");
  expect(priorSheetText(null)).toBe("");
});

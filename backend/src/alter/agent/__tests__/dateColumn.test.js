import { polishDraft } from "../outputCheck.js";
import { inDateColumn } from "../../core/dateColumn.js";

const table = (...cells) => ["| 날짜 | 항목 |", "|---|---|", ...cells.map((cell) => `| ${cell} | 간식 |`)].join("\n");
const polish = (content) => polishDraft({ kind: "document", title: "캠프 정산서", content }, { now: new Date("2026-12-27T03:00:00Z"), zone: "Asia/Seoul" }).content;

test("한 열이 모두 날짜면 1/8도 1/11과 같은 꼴로 적는다", () => {
  expect(polish(table("1/8", "1/9", "1/11"))).toBe(table("2027. 1. 8.(금)", "2027. 1. 9.(토)", "2027. 1. 11.(월)"));
  expect(polish(table("1/8", "1/11(월)"))).toBe(table("2027. 1. 8.(금)", "2027. 1. 11.(월)"));
});

test("표 아래 글의 같은 월/일도 날짜로 적는다", () => {
  expect(polish(`${table("1/8", "1/11")}\n\n1/8 영수증은 1/11과 금액이 같습니다. 완료 2/8`)).toContain("2027. 1. 8.(금) 영수증은 2027. 1. 11.(월)과 금액이 같습니다. 완료 2/8");
});

test("몇 가운데 몇인 열과 표 밖의 글은 날짜로 보지 않는다", () => {
  for (const text of [table("3/12", "11/12"), table("1/2", "3/4"), table("1/8", "11/40"), table("1/8", "없음", "1/11"), "완료 1/8, 1/9"]) {
    const at = text.search(/\d+\/\d/);
    expect(inDateColumn(text, at)).toBe(false);
  }
});

test("범위의 뒤쪽 날짜도 앞쪽과 같은 꼴로 적는다", () => {
  expect(polish("- 답사: 1/3(일) ~ 1/5")).toBe("- 답사: 2027. 1. 3.(일) ~ 2027. 1. 5.(화)");
  expect(polish("| 기간 | 할 일 |\n|---|---|\n| 1/3 ~ 1/5 | 답사 |\n| 1/6 | 신청 |")).toContain("| 2027. 1. 3.(일) ~ 2027. 1. 5.(화) |");
  for (const text of ["1/3 ~ 1/2", "13/40 ~ 1/5", "1/4 ~ 2/4"]) expect(inDateColumn(text, text.lastIndexOf(" ") + 1)).toBe(false);
});

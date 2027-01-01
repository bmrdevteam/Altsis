/** 출력 문서를 서류답게: 답하지 않은 칸은 빠지고, 문서의 언어로 적고, 낸 학생의 학년과 반이 나온다. */
import { fillOutput, TOutputField } from "./fill";
import { outputLocale } from "./locale";
import { markHtml } from "./marks";
import { tidyAnswerTables } from "./tables";

const fields: TOutputField[] = [
  { _id: "why", label: "사유", type: "textarea" },
  { _id: "cost", label: "여비", type: "number" },
  { _id: "day", label: "날짜", type: "date" },
  { _id: "done", label: "처리 상태", type: "radio", options: ["접수", "마침"], permission: "owner" },
  { _id: "trip", label: "출장지", type: "radio", options: ["시청", "교육청"], displayCondition: { enabled: true, logic: "and", conditions: [{ fieldId: "why", operator: "equals", value: "출장" }] } },
];
const field = (id: string) => markHtml({ kind: "field", fieldId: id }, "자리");
const boxes = (id: string) => markHtml({ kind: "boxes", fieldId: id }, "자리");
const row = (...pairs: [string, string][]) => `<tr>${pairs.map(([name, value]) => `<th>${name}</th><td${pairs.length === 1 ? ' colspan="3"' : ""}><p>${value}</p></td>`).join("")}</tr>`;
const table = (...rows: string[]) => `<table><tbody>${rows.join("")}</tbody></table>`;
const seen = (content: string, data: object, more: object = {}) => {
  const page = document.createElement("div");
  page.innerHTML = fillOutput(content, { fields, data, submittedAt: "2027-01-01T03:00:00Z", ...more });
  return page;
};

describe("답하지 않은 칸", () => {
  test("낸 문서에서는 빠지고, 남은 쌍이 자리를 넓힌다. 단위만 남지 않는다", () => {
    const page = seen(table(row(["사유", field("why")]), row(["날짜", field("day")], ["여비", `${field("cost")}원`])), { why: "연수", day: "2027-03-18" });
    expect(page.textContent).not.toContain("원");
    expect(Array.from(page.querySelectorAll("tr")).map((one) => one.children.length)).toEqual([2, 2]);
    expect(page.querySelectorAll("td")[1].colSpan).toBe(3);
  });

  test("0은 답이다. 받는 사람이 표시할 네모와, 만든 사람이 비워 둔 칸은 남는다", () => {
    const page = seen(table(row(["여비", `${field("cost")}원`]), row(["처리", boxes("done")]), row(["도장", ""])), { cost: 0 });
    expect(page.querySelectorAll("tr")).toHaveLength(3);
    expect(page.textContent).toContain("0원");
  });

  test("조건에 맞지 않아 묻지 않은 칸은 네모도 빠진다", () => {
    const content = table(row(["사유", field("why")]), row(["출장지", boxes("trip")]));
    expect(seen(content, { why: "연가" }).querySelectorAll("tr")).toHaveLength(1);
    expect(seen(content, { why: "출장" }).querySelectorAll("tr")).toHaveLength(2);
  });

  test("표가 통째로 비면 소제목도 빠진다", () => {
    const page = seen(`### 결과\n\n${table(row(["사유", field("why")]))}\n\n<p>끝</p>`, {});
    expect(page.textContent?.trim()).toBe("끝");
  });

  test("쓰는 동안에는 아직 빈 칸도 보인다", () => {
    expect(seen(table(row(["사유", field("why")])), {}, { submittedAt: null }).querySelectorAll("tr")).toHaveLength(1);
  });
});

describe("학년과 반", () => {
  const content = table(row(["이름", markHtml({ kind: "submitter" }, "낸 사람")], ["학년·반", markHtml({ kind: "submitterClass" }, "학년·반")]));
  test.each([
    [{ grade: "2", group: "1" }, "2학년 1반"],
    [{ grade: "2학년", group: "가람" }, "2학년 가람"],
    [{ grade: "3" }, "3학년"],
  ])("%p → %s", (submitterClass, text) => expect(seen(content, {}, { submitter: "이도윤", submitterClass }).textContent).toContain(text));

  test("학년이 없는 사람(교사, 보호자)의 문서에서는 칸이 빠진다", () => {
    expect(seen(content, {}, { submitter: "김서연" }).querySelectorAll("th")).toHaveLength(1);
  });
});

describe("문서의 언어", () => {
  test("자리의 이름이 아니라 만든 사람이 적은 글을 따른다", () => {
    expect(outputLocale(`<h1>Absence Note</h1>${field("why")}`)).toBe("en");
    expect(outputLocale("<h1>결석 신고서</h1>")).toBe("ko");
    expect(outputLocale(field("why"))).toBe("ko"); // 글이 없으면 화면의 언어
  });

  test("영어 문서는 한국어 화면에서도 날짜와 학년이 영어다", () => {
    const text = seen(`<p>Date: ${markHtml({ kind: "submittedAt" }, "낸 날")} ${field("day")} ${markHtml({ kind: "submitterClass" }, "학년")}</p>`, { day: "2027-03-18" }, { submitterClass: { grade: "7" } }).textContent;
    expect(text).toMatch(/January 1, 2027 Thu, 03\/18\/2027 Grade 7/);
  });
});

describe("응답 문서의 표", () => {
  const TABLE = "| 품목 | 금액 |\n| --- | --- |\n| 비커 | 42,000원 |\n|  |  |\n|  |  |";
  test("쓰지 않은 빈 줄을 빼고 금액을 오른쪽에 맞춘다", () => {
    expect(tidyAnswerTables(`앞\n\n${TABLE}\n\n뒤`, true)).toBe("앞\n\n| 품목 | 금액 |\n| --- | ---: |\n| 비커 | 42,000원 |\n\n뒤");
  });
  test("쓰는 동안에는 빈 줄을 남기고, 모두 비면 한 줄만 둔다", () => {
    expect(tidyAnswerTables(TABLE, false).split("\n")).toHaveLength(5);
    expect(tidyAnswerTables("| 가 |\n| --- |\n|  |\n|  |", true).split("\n")).toHaveLength(3);
  });
});

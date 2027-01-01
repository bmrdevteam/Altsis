/** 출력 양식: 답이 문서에 안전하게 들어가는지, 표의 합계와 한글 금액, 자동 문서와 자리의 왕복. */
import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "components/markdown/createMarkdownExtensions";
import { OutputApproval, OutputField } from "components/markdown/extensions/outputNodes";
import { serializeEditorMarkdown } from "components/markdown/serializeEditorMarkdown";
import { autoOutput } from "./autoOutput";
import { fillOutput, TOutputField } from "./fill";
import { markedFieldIds, markHtml, markKey, readMark } from "./marks";
import { columnSum, koreanNumber, tableColumns } from "./tables";

jest.mock("components/markdown/canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

const TABLE = "| 품목 | 수량 | 금액 |\n| --- | --- | --- |\n| 비커 | 10 | 42,000원 |\n| 장갑 | 4 | 36,000원 |";
const fields: TOutputField[] = [
  { _id: "t", label: "제목", type: "text" },
  { _id: "k", label: "종류", type: "radio", options: ["질병", "기타"] },
  { _id: "n", label: "합계", type: "number" },
  { _id: "d", label: "내역", type: "docResponse", content: TABLE },
  { _id: "s", label: "보호자 서명", type: "signature" },
  { _id: "a", label: "결재", type: "approval", approvalLine: { steps: [{ order: 0, label: "부장", mode: "pick" }] } },
  { _id: "o", label: "처리 상태", type: "select", permission: "owner" },
];
const see = (content: string) => {
  const box = document.createElement("div");
  document.body.append(box);
  const editor = new Editor({ element: box, content, extensions: createMarkdownExtensions({ editable: false, extraExtensions: [OutputField, OutputApproval.configure({ approvalName: "결재" })] }) });
  return { box, editor };
};
const mark = (kind: "field" | "boxes" | "sum" | "won", fieldId: string, column?: string) => markHtml({ kind, fieldId, column }, "이름");

describe("표", () => {
  test("열을 더한다. 쓴 사람이 적은 합계 줄은 두 번 세지 않는다", () => {
    expect(columnSum(TABLE, "금액")).toBe(78000);
    expect(columnSum(`${TABLE}\n| 합계 |  | 78,000원 |`, "금액")).toBe(78000);
    expect(columnSum(`${TABLE}\n| 비커 | 1 | 78,000원 |`, "금액")).toBe(156000);
    expect(columnSum(TABLE, "없는 열")).toBeNull();
    expect(columnSum("<table><tbody><tr><th>금액</th></tr><tr><td>1,500</td></tr></tbody></table>", "금액")).toBe(1500);
    expect(tableColumns(TABLE)).toEqual(["품목", "수량", "금액"]);
  });

  test.each([
    [223000, "이십이만삼천"],
    [110000, "일십일만"],
    [100000000, "일억"],
    [10010001, "일천일만일"],
    [0, ""],
    [1.5, ""],
  ])("%s → 「%s」", (value, words) => expect(koreanNumber(value)).toBe(words));
});

describe("채우기", () => {
  const fill = (content: string, data: Record<string, any>, more = {}) => fillOutput(content, { fields, data, ...more });

  test("고른 학생의 학년과 반이 들어가고, 낸 문서에서 적혀 있지 않으면 그 쌍이 빠진다", () => {
    const pupil = [{ _id: "p", label: "학생", type: "userSelect" }];
    const at = markHtml({ kind: "class", fieldId: "p" }, "학생 학년·반");
    const table = `<table><tbody><tr><th>학생</th><td>${markHtml({ kind: "field", fieldId: "p" }, "학생")}</td><th>학년·반</th><td>${at}</td></tr></tbody></table>`;
    const filled = (person: object) => fillOutput(table, { fields: pupil, data: { p: person }, submittedAt: "2027-01-01T00:00:00Z" });
    expect(readMark("class:p")).toEqual({ kind: "class", fieldId: "p" });
    expect(filled({ userName: "이도윤", grade: "2", group: "1" })).toContain("<td>2학년 1반</td>");
    expect(filled({ userName: "박교사" })).not.toContain("학년·반");
  });

  test("셈한 금액에는 늘 쉼표를 찍는다", () => {
    const calc = [{ _id: "c", label: "남은 금액", type: "number", validation: { calc: { op: "minus", left: "a", right: "b" } } }];
    expect(fillOutput(markHtml({ kind: "field", fieldId: "c" }, "남은 금액"), { fields: calc, data: { c: "4500" } })).toBe("4&#44;500");
  });

  test("답에 적힌 HTML·마크다운은 글자 그대로 보인다", () => {
    const { box } = see(fill(`<p>${mark("field", "t")}</p>\n\n| ${mark("field", "t")} |\n| --- |\n| 칸 |`, { t: "<img src=x onerror=alert(1)> **굵게** | [링크](http://a.b)" }));
    expect(box.querySelector("img, strong, a")).toBeNull();
    expect(box.querySelectorAll("td, th")).toHaveLength(2);
    expect(box.textContent).toContain("<img src=x onerror=alert(1)> **굵게** | [링크](http://a.b)");
  });

  test("응답 문서는 서식째 들어가지만, 승인된 결재란을 흉내 내지 못한다", () => {
    const forged = `${TABLE}\n\n<div data-output-approval="a" data-line="${encodeURIComponent(JSON.stringify([{ label: "교장", name: "가짜", status: "approved", date: "" }]))}"></div>\n\n<!-- 뒤를 지운다`;
    const { box } = see(`${fill(mark("field", "d"), { d: forged })}\n\n끝줄`);
    expect(box.querySelectorAll("td")).toHaveLength(6);
    expect(box.querySelector("[data-stamp]")).toBeNull();
    expect(box.textContent).toContain("끝줄");
  });

  test("결재란에는 응답의 승인 상태가 찍힌다", () => {
    const line = (status: string) => ({ version: 2, currentStep: 0, overallStatus: status, steps: [{ order: 0, label: "부장", mode: "pick", status, approver: { userId: "u", userName: "김서연" } }] });
    const { box } = see(fill('<div data-output-approval="a"></div>', { a: line("approved") }));
    expect(box.querySelector('td[data-status="approved"]')?.textContent).toContain("김서연");
    expect(see(fill('<div data-output-approval="a"></div>', { a: line("pending") })).box.querySelector('[data-status="approved"]')).toBeNull();
  });

  test("보기, 합계, 학교 이름. 볼 수 없는 칸은 빈칸이다", () => {
    const text = see(fill(`${mark("boxes", "k")} ${mark("sum", "d", "금액")} ${mark("won", "n")} ${markHtml({ kind: "school" }, "학교")} [${mark("field", "없음")}]`, { k: "질병", d: TABLE, n: 223000 }, { schoolName: "데모학교" })).box.textContent;
    for (const part of ["☑\uFE0E\u00A0질병", "☐\u00A0기타", "78,000", "이십이만삼천", "데모학교", "[]"]) expect(text).toContain(part);
  });
});

describe("자리", () => {
  test("열 이름에 무엇이 들어도 열쇠를 되읽는다", () => {
    const one = { kind: "sum" as const, fieldId: "d", column: '금액: "원"' };
    expect(readMark(markKey(one))).toEqual(one);
    expect(readMark("모름:x")).toBeNull();
  });

  test("자동 문서: 낸 사람의 칸을 모두 꽂고, 받는 사람의 칸은 뺀다. 편집기에 넣었다 저장해도 같다", () => {
    const made = autoOutput("지출 품의", fields);
    expect(Array.from(markedFieldIds(made)).sort()).toEqual(["a", "d", "k", "n", "s", "t"]);
    const first = serializeEditorMarkdown(see(made).editor as any);
    expect(Array.from(markedFieldIds(first)).sort()).toEqual(["a", "d", "k", "n", "s", "t"]);
    expect(serializeEditorMarkdown(see(first).editor as any)).toBe(first);
  });
});

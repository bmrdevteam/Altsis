/**
 * 기안문 양식을 모델·바깥 AI에게 보일 모양(2026-12-20 기안문 요청 품질).
 */
import { docResponsePromptBlock, docResponseReadingText, promptCurrentResponses, redactHtmlImages } from "../../src/services/docResponseText.js";
import { describeDocResponseSlotsForPrompt, extractDocResponseSlots, redactImagesForPrompt } from "../../src/services/formResponseSlots.js";
import { hideOutgoing, NUMBER_MASK } from "../../src/alter/aiTask/contract.js";
import { handoffInstruction } from "../../src/services/alterAiTaskKinds.js";
import { ALTER_SAFETY_ETHICS_STAFF } from "../../src/services/alterCorePrompt.js";

const LOGO = `data:image/png;base64,${"iVBORw0KGgo".repeat(400)}`;
const TEMPLATE = `<table><tbody><tr><td><img src="${LOGO}" width="183"></td><td><p>수신</p></td><td><p>내부결재</p></td></tr>
<tr><td><p>제목</p></td><td colspan="2"><p>(작성)</p></td></tr></tbody></table>
<p>가. 일시: (일시 입력)</p><p>나. 대상: (대상 입력)</p><p>(본문 작성)</p><img src="https://next.altsis.org/a.png">`;

describe("docResponseText", () => {
  test("HTML <img> data URL becomes a keep-image placeholder; short urls stay", () => {
    const out = redactImagesForPrompt(`![로고](${LOGO})\n${TEMPLATE}`);
    expect(out).not.toContain("base64");
    expect(out).toContain("![로고](<<KEEP_IMAGE_1>>)");
    expect(out).toContain('src="<<KEEP_IMAGE_2>>"');
    expect(out).toContain('src="https://next.altsis.org/a.png"');
    expect(redactHtmlImages('<img src="x.png">')).toBe('<img src="x.png">');
  });

  test("the reading text keeps words and write spots, without HTML or pictures", () => {
    const text = docResponseReadingText(TEMPLATE);
    expect(text).toContain("[그림] | 수신 | 내부결재");
    expect(text).toContain("제목 | (작성)");
    expect(text).toContain("가. 일시: (일시 입력)");
    expect(text).not.toMatch(/<|base64/);
  });

  test("outside AI gets the reading text, Alter keeps template and base", () => {
    const block = docResponsePromptBlock({ handoff: true, template: TEMPLATE, base: TEMPLATE, limit: 3000 });
    expect(block).toContain("<<<DOC");
    expect(block).not.toContain("<table");
    expect(block.length).toBeLessThan(600);
    const own = docResponsePromptBlock({ handoff: false, template: "T", base: "B", limit: 3000 });
    expect(own).toContain("<<<TEMPLATE\nT\n>>>");
    expect(own).toContain("<<<BASE\nB\n>>>");
  });

  test("채울 칸이 있는 양식은 Alter 모델에게도 HTML 대신 읽기용 글만 보인다", () => {
    const shown = redactImagesForPrompt(TEMPLATE);
    const block = docResponsePromptBlock({ slotted: true, template: shown, base: shown, limit: 3000 });
    expect(block).toContain("[그림] | 수신 | 내부결재");
    expect(block).toContain("(본문 작성)");
    expect(block).not.toMatch(/<table|KEEP_IMAGE|width=/);
    const fields = [{ fieldId: "a", type: "docResponse" }, { fieldId: "b", type: "docResponse" }];
    const now = promptCurrentResponses({ a: TEMPLATE, b: TEMPLATE }, fields, false, new Set(["a"]));
    expect(now.a).not.toContain("<table");
    expect(now.b).toContain("<table");
  });

  test("「(일시 입력)」처럼 무엇을 적을지 붙은 자리도 칸이다", () => {
    const raws = extractDocResponseSlots(TEMPLATE).map((s) => s.raw);
    expect(raws).toEqual(["(작성)", "(일시 입력)", "(대상 입력)", "(본문 작성)"]);
    expect(describeDocResponseSlotsForPrompt(TEMPLATE).list).toContain("2. (일시 입력)");
  });
});

describe("outgoing masks", () => {
  test("numbers inside ids, urls and base64 are not masked; phone and student numbers are", () => {
    const out = hideOutgoing("id=7a4ff4d7-edbe-48d9-9e4d-b123456fe689 key=bmr%2Fposts%2F1734567890_M0K.png 연락처 010-1234-5678. 학번 20231234", [], {});
    expect(out.text).toBe(`id=7a4ff4d7-edbe-48d9-9e4d-b123456fe689 key=bmr%2Fposts%2F1734567890_M0K.png 연락처 ${NUMBER_MASK}. 학번 ${NUMBER_MASK}`);
  });

  test("Alter's chat safety block is left out of the outside AI's instruction", () => {
    expect(handoffInstruction(`${ALTER_SAFETY_ETHICS_STAFF}\n\nYou are Alter, a drafting assistant.`)).toBe("You are Alter, a drafting assistant.");
  });
});

test("빈 칸이 이어진 표 줄도 바로 읽는다", () => {
  const row = `<tr><td>이름</td>${"<td></td>".repeat(40)}<td>비고</td></tr>`;
  const started = Date.now();
  expect(docResponseReadingText(row)).toBe(`이름 |${" |".repeat(40)} 비고`);
  expect(Date.now() - started).toBeLessThan(1000);
});

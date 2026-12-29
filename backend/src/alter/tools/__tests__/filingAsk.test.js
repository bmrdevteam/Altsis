import {
  FILING_ASK_TAIL,
  FILING_NEEDS_MATERIAL,
  filingMaterialGap,
  filingNeedsJudge,
  filingSlotNames,
  materialAddsContent,
} from "../lib/filingAsk.js";
import { resolveFormResponseDraftContext } from "../lib/formResponseDraftTarget.js";

// 2026-12-18 alter-test: 「이 양식에 맞게 기안 작성 가능한가요?」에 빈 기안 초안 + 6.32 Alt.
const template = [
  "| 항목 | 내용 |",
  "| --- | --- |",
  "| 제목 | (작성) |",
  "| 품명 | (작성) |",
  "| 수량 | (작성) |",
  "| 금액 | (작성) |",
  "| 구입 사유 | (작성) |",
].join("\n");
const fields = [{ fieldId: "doc", label: "기안문", type: "docResponse", template }];
const page = (extra = {}) => ({
  pageType: "form-response",
  formId: "f",
  formTitle: "물품 구입 기안",
  fields,
  responses: { doc: template },
  ...extra,
});
const ctxOf = (pageContext, extra = {}) => ({ userMessage: "이 양식에 맞게 기안 작성 가능한가요?", pageContext, ...extra });

describe("응답 초안 재료 계약(빈 기안 대신 채울 칸 되묻기)", () => {
  test("넣을 내용이 없으면 초안을 만들지 않고 채울 칸을 한 번 묻는다", () => {
    const out = resolveFormResponseDraftContext({ ctx: ctxOf(page()), hints: { material: "" } });
    expect(out.stop).toMatch(/초안을 만들지 않았습니다/);
    expect(out.ask.question).toContain("물품 구입 기안");
    expect(out.ask.question).toContain(FILING_ASK_TAIL);
    expect(out.ask.facts).toBe("채울 칸: 제목, 품명, 수량, 금액, 구입 사유");
    expect(out.ask.allowText).toBe(true);
    expect(out.ask.options).toHaveLength(1);
  });

  test("material이 양식 이름만 되풀이하면 재료가 아니다(「물품 구입 기안 써 줘」, 2026-12-18 측정)", () => {
    for (const material of ["물품 구입", "물품 구입 기안", "물품 구입 기안 써 줘", "기안 작성해 줘"]) {
      const out = resolveFormResponseDraftContext({ ctx: ctxOf(page()), hints: { material } });
      expect(out?.ask?.question).toContain(FILING_ASK_TAIL);
    }
  });

  test("양식에 없는 낱말이나 숫자가 있으면 재료다", () => {
    expect(materialAddsContent("복사 용지", page())).toBe(true);
    expect(materialAddsContent("품명 3개", page())).toBe(true);
    expect(materialAddsContent("구입 사유는 프린터 고장", page())).toBe(true);
    expect(materialAddsContent("물품 구입을 기안", page())).toBe(false);
  });

  test("사용자가 내용을 주면 그대로 초안을 만든다", () => {
    const out = resolveFormResponseDraftContext({ ctx: ctxOf(page()), hints: { material: "복사 용지 5박스 45,000원, 3학년 시험지 인쇄용" } });
    expect(out).toBeNull();
    // 금액 칸이 있는데 내용에 금액이 없으면 모델을 부르기 전에 금액만 묻는다(#2291).
    const noAmount = resolveFormResponseDraftContext({ ctx: ctxOf(page()), hints: { material: "복사 용지 5박스, 3학년 시험지 인쇄용" } });
    expect(noAmount.ask.question).toContain("- 금액");
    expect(noAmount.ask.question).toContain(FILING_ASK_TAIL);
  });

  test("규칙이 바로 넘긴 턴(material 없음)은 화면에 재료가 없으면 모델이 사용자 말을 보게 한다", () => {
    // 금액 칸이 비면 그것부터 코드가 묻고(#2291), 날짜·금액 칸이 없는 양식이면 모델이 사용자 말을 본다.
    expect(resolveFormResponseDraftContext({ ctx: ctxOf(page()) }).ask.question).toContain("- 금액");
    const plain = template.replace("| 금액 | (작성) |\n", "");
    const out = resolveFormResponseDraftContext({ ctx: ctxOf(page({ fields: [{ ...fields[0], template: plain }], responses: { doc: plain } })) });
    expect(out).toEqual({ stop: FILING_NEEDS_MATERIAL });
    // 화면에 재료가 있거나, 바로 앞 답이 이 되묻기면 바로 만든다(되묻기에 답한 말).
    const receipt = { kind: "image", key: "alt/alter/r.png", name: "영수증.png" };
    expect(resolveFormResponseDraftContext({ ctx: ctxOf(page({ attachments: [receipt] })) })).toBeNull();
    const asked = filingMaterialGap({ page: page(), material: "" });
    expect(resolveFormResponseDraftContext({ ctx: ctxOf(page(), { priorAnswer: asked.ask.question }) }).ctx.pageContext.askAnswered).toBe(true);
  });

  test("filingNeedsJudge: 응답 화면이 아니거나 칸이 없으면 보지 않는다", () => {
    expect(filingNeedsJudge({ page: page() })).toBe(true);
    expect(filingNeedsJudge({ page: { pageType: "forms" } })).toBe(false);
    expect(filingNeedsJudge({ page: page({ fields: [] }) })).toBe(false);
  });

  test("첨부(영수증 사진)·자료 글이 있으면 묻지 않는다", () => {
    const receipt = { kind: "image", key: "alt/alter/r.png", name: "영수증.png" };
    expect(filingMaterialGap({ page: page({ attachments: [receipt] }), material: "" })).toBeNull();
    expect(filingMaterialGap({ page: page({ sourceText: "회의록 내용" }), material: "" })).toBeNull();
  });

  test("이미 쓴 응답을 고치는 화면(원본과 글자가 다름)은 묻지 않는다", () => {
    const written = template.replace("| 품명 | (작성) |", "| 품명 | 복사 용지 |");
    expect(filingMaterialGap({ page: page({ responses: { doc: written } }), material: "" })).toBeNull();
  });

  test("편집기가 원본 표를 HTML로 바꿔 담아도 글자가 같으면 빈 응답으로 본다", () => {
    const html = "<table><tr><td>항목</td><td>내용</td></tr><tr><td>제목</td><td>(작성)</td></tr><tr><td>품명</td><td>(작성)</td></tr>" +
      "<tr><td>수량</td><td>(작성)</td></tr><tr><td>금액</td><td>(작성)</td></tr><tr><td>구입 사유</td><td>(작성)</td></tr></table>";
    expect(filingMaterialGap({ page: page({ responses: { doc: html } }), material: "" })).not.toBeNull();
  });

  test("한 번만 묻는다: 바로 앞 답이 이 되묻기면 견본으로라도 쓴다", () => {
    const first = filingMaterialGap({ page: page(), material: "" });
    const priorAnswer = [first.ask.facts, first.ask.question].join("\n\n");
    expect(filingMaterialGap({ page: page(), material: "", priorAnswer })).toBeNull();
  });

  test("일반 칸 양식은 칸 이름을 센다", () => {
    const plain = page({
      fields: [
        { fieldId: "t", label: "조퇴 사유", type: "textarea" },
        { fieldId: "d", label: "조퇴 날짜", type: "date" },
      ],
      responses: {},
    });
    expect(filingSlotNames(plain)).toEqual(["조퇴 사유", "조퇴 날짜"]);
    expect(filingMaterialGap({ page: plain, material: " " }).ask.facts).toBe("채울 칸: 조퇴 사유, 조퇴 날짜");
  });
});

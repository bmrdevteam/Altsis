import { formResponseCard, withoutLeadingTitle } from "./formResponseCard";

const snap = {
  formId: "f1",
  formTitle: "물품 구입 기안",
  fields: [
    { fieldId: "purpose", label: "구입 목적", type: "textarea" },
    { fieldId: "items", label: "품목·금액", type: "textarea" },
    { fieldId: "body", label: "", type: "docResponse" },
    { fieldId: "due", label: "납품 날짜", type: "date" },
  ],
  responses: {},
};

describe("양식 응답 초안 카드", () => {
  test("제목은 양식 이름 한 번, 요약은 쉬운 말, 비운 칸은 확인할 칸으로", () => {
    const card = formResponseCard(
      {
        writeMode: "refine",
        byField: { purpose: "실험 수업용 교구 구입", items: "현미경 외 3종", body: "# 기안 본문\n세부 내용" },
      },
      snap as any
    );
    expect(card.title).toBe("물품 구입 기안");
    expect(card.meta).toBe("양식 응답 초안");
    expect(card.summary).toBe("4칸 중 3칸 채움 · 아직 넣지 않음");
    expect(card.checkNote).toBe("확인할 칸 1개: 납품 날짜");
    expect(`${card.meta} ${card.summary}`).not.toMatch(/필드|반영/);
  });

  test("칸 이름을 본문 제목에서 땄으면 본문에서는 그 제목을 뺀다(같은 제목 두 번 보이지 않게)", () => {
    const card = formResponseCard({ byField: { body: "# 기안 본문\n세부 내용" } }, snap as any);
    const entry = card.entries.find((e) => e.fieldId === "body")!;
    expect(entry.label).toBe("기안 본문");
    expect(entry.text).toBe("세부 내용");
  });

  test("본문이 한 줄뿐이면 이름은 칸 종류로 두고 본문은 그대로", () => {
    const card = formResponseCard({ byField: { body: "세부 내용" } }, snap as any);
    const entry = card.entries[0];
    expect(entry.text).toBe("세부 내용");
    expect(entry.label).not.toBe("세부 내용");
  });

  test("양식 화면이 아니면 첫 제목이나 기본 이름을 쓰고, 넣은 뒤에는 '아직 넣지 않음'을 빼고, 이미 쓴 칸은 그대로라고 알린다", () => {
    expect(formResponseCard({ byField: { a: "# 출장 보고\n내용" } }).title).toBe("출장 보고");
    expect(formResponseCard({ byField: { a: "내용" } }).title).toBe("양식 응답 초안");
    const kept = formResponseCard(
      { fillEmptyOnly: true, byField: { purpose: "새 목적" } },
      { ...snap, responses: { purpose: "원래 목적", items: "x", body: "y", due: "2026-12-20" } } as any,
      true
    );
    expect(kept.summary).toBe("1칸 중 1칸 채움 · 이미 쓴 1칸은 그대로");
  });

  test("withoutLeadingTitle은 마크다운·HTML·첫 줄 제목을 뺀다", () => {
    expect(withoutLeadingTitle("## 안내\n본문", "안내")).toBe("본문");
    expect(withoutLeadingTitle("<h2>안내</h2><p>본문</p>", "안내")).toBe("<p>본문</p>");
    expect(withoutLeadingTitle("안내\n본문", "안내")).toBe("본문");
    expect(withoutLeadingTitle("다른 제목\n본문", "안내")).toBe("다른 제목\n본문");
  });
});

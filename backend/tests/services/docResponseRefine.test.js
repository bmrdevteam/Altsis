import {
  docResponseGapsNote,
  keepCurrentSlotValues,
  readDocResponseSlotValues,
  unfilledDocResponseSlots,
} from "../../src/services/docResponseRefine.js";
import { DOC_TEMPLATE } from "../fixtures/approvalForm.js";

const filled = (title, body, amount) =>
  DOC_TEMPLATE.replace("| 제목 | (작성) |", `| 제목 | ${title} |`)
    .replace("| (본문 작성) |", `| ${body} |`)
    .replace("(금액 작성)", amount);

describe("#868 기안문 칸별 값 읽기", () => {
  test("지금 응답을 양식 원본의 작성 칸에 맞춰 칸 순서대로 읽는다", () => {
    expect(readDocResponseSlotValues(DOC_TEMPLATE, filled("옛 제목", "옛 본문", "1,000원"))).toEqual([
      "옛 제목",
      "옛 본문",
      "1,000원",
    ]);
  });

  test("편집기가 표 칸 공백을 바꿔도 맞추고, 칸 표시 그대로인 칸은 빈 값이다", () => {
    const reformatted = filled("옛 제목", "(본문 작성)", "1,000원")
      .replace("| 제목 | 옛 제목 |", "|제목|   옛 제목   |")
      .replace("\n\n|", "\n|");
    expect(readDocResponseSlotValues(DOC_TEMPLATE, reformatted)).toEqual(["옛 제목", "", "1,000원"]);
  });

  test("골격이 다르거나 양식에 작성 칸이 없으면 맞추지 않는다", () => {
    expect(readDocResponseSlotValues(DOC_TEMPLATE, "# 다른 문서\n본문")).toBeNull();
    expect(readDocResponseSlotValues("| 수신 | 교장 |", "| 수신 | 교장 |")).toBeNull();
    expect(readDocResponseSlotValues(DOC_TEMPLATE, "")).toBeNull();
  });

  test("표 칸 값은 다른 칸으로 넘어가지 않고, 맞지 않는 긴 문서도 빨리 끝난다", () => {
    const longMismatch = `${"| 가 | 나 |\n".repeat(2000)}끝`;
    const started = Date.now();
    expect(readDocResponseSlotValues(DOC_TEMPLATE, longMismatch)).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });

  test("쓰지 않은 칸은 지킬 값으로 채운다", () => {
    const merged = filled("새 제목", "(본문 작성)", "(금액 작성)");
    const out = keepCurrentSlotValues(DOC_TEMPLATE, merged, ["옛 제목", "옛 본문", "1,000원"]);
    expect(out).toBe(filled("새 제목", "옛 본문", "1,000원"));
    expect(keepCurrentSlotValues(DOC_TEMPLATE, merged, null)).toBe(merged);
  });

  test("빈 작성 칸을 찾고, 답에 붙일 줄을 만든다", () => {
    expect(unfilledDocResponseSlots(filled("제목", "(본문 작성)", "(금액 작성)"))).toEqual(["(본문 작성)", "(금액 작성)"]);
    expect(docResponseGapsNote([{ label: "기안문", slots: ["(본문 작성)"] }, { label: "x", slots: [] }])).toBe(
      " 채우지 못한 칸: 「기안문」 (본문 작성). 직접 채우거나 내용을 더 알려 주세요."
    );
    expect(docResponseGapsNote([])).toBe("");
  });

  test("문서 칸 하나 안의 작성 자리를 다 채우면 몇 곳인지 밝힌다(#2407: 「1개 칸만 채웠다」로 읽힘)", () => {
    expect(docResponseGapsNote([{ label: "시간표", slots: [], total: 4 }])).toBe(" 문서 칸 「시간표」 작성 자리 4곳을 모두 채웠습니다.");
  });
});

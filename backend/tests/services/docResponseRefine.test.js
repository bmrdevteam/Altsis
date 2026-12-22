import {
  describeRefineSlots,
  docResponseGapsNote,
  docResponseRefinePlan,
  keepCurrentSlotValues,
  readDocResponseSlotValues,
  unfilledDocResponseSlots,
} from "../../src/services/docResponseRefine.js";
import { DOC_TEMPLATE } from "../fixtures/approvalForm.js";
import { mapSlotFillsToValues, resolveDocResponseSlots } from "../../src/services/formResponseSlots.js";

const LOGO = `data:image/png;base64,${"A".repeat(60000)}`;
/** 편집기(TipTap) 양식: 작성 표시 없이 빈 표 칸이 채울 칸이고, 로고는 data URL 그림이다. */
const HTML_TEMPLATE = `<table><tbody><tr><td><img src="${LOGO}"></td><td></td></tr></tbody></table><table><tbody><tr><th>수신</th><td>교장</td></tr><tr><th>경유</th><td></td></tr><tr><th>제목</th><td></td></tr><tr><th>본문</th><td><p></p></td></tr></tbody></table>`;
/** 같은 양식을 편집기가 다시 저장한 옛 기안: 속성·문단·꾸밈이 바뀌었다. */
const htmlFilled = (title, body) =>
  `<table style="width:100%"><colgroup><col><col></colgroup><tbody><tr><td colwidth="90"><p><img src="${LOGO}" alt=""></p></td><td><p></p></td></tr></tbody></table><table><tbody><tr><th><p>수신</p></th><td><p>교장</p></td></tr><tr><th><p>경유</p></th><td><p></p></td></tr><tr><th><p>제목</p></th><td><p><strong>${title}</strong></p></td></tr><tr><th><p>본문</p></th><td><p>${body}</p><p>끝.</p></td></tr></tbody></table>`;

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

describe("#2481 편집기가 고친 옛 기안도 칸 위치로 읽기", () => {
  test("편집기 양식의 빈 표 칸(추론 칸)을 다시 저장된 옛 기안에서 칸 위치대로 읽는다", () => {
    const labels = resolveDocResponseSlots(HTML_TEMPLATE).map((s) => s.label);
    expect(labels).toEqual(["빈칸", "경유", "제목", "본문"]);
    expect(readDocResponseSlotValues(HTML_TEMPLATE, htmlFilled("과학 동아리 실험 물품 구입", "비커 10개"))).toEqual([
      "",
      "",
      "과학 동아리 실험 물품 구입",
      "비커 10개\n끝.",
    ]);
  });

  test("다듬기는 칸이 있는 양식이면 늘 양식 원본에서 시작하고, 맞추지 못한 옛 응답은 참고만 한다", () => {
    const aligned = docResponseRefinePlan({ writeMode: "refine", template: HTML_TEMPLATE, current: htmlFilled("옛 제목", "옛 본문") });
    expect(aligned.base).toBe(HTML_TEMPLATE);
    expect(aligned.currentValues[2]).toBe("옛 제목");
    const other = docResponseRefinePlan({ writeMode: "refine", template: DOC_TEMPLATE, current: "# 다른 문서\n본문" });
    expect(other).toEqual({ base: DOC_TEMPLATE.trim(), currentValues: null });
    expect(describeRefineSlots(other.base, null, true)).toContain("옛 글은 참고만 하고 위 칸을 모두 SLOT으로 새로 쓰세요");
    expect(describeRefineSlots(other.base, null, false)).toBe("1. (작성)\n2. (본문 작성)\n3. (금액 작성)");
    expect(docResponseRefinePlan({ writeMode: "refine", template: "| 수신 | 교장 |", current: "x" })).toBeNull();
    expect(docResponseRefinePlan({ writeMode: "create", template: DOC_TEMPLATE, current: "x" })).toBeNull();
  });

  test("쓰지 않은 칸은 편집기 양식에서도 옛 값을 지킨다", () => {
    const slots = resolveDocResponseSlots(HTML_TEMPLATE);
    const merged = HTML_TEMPLATE.slice(0, slots[2].start) + "새 제목" + HTML_TEMPLATE.slice(slots[2].end);
    const out = keepCurrentSlotValues(HTML_TEMPLATE, merged, ["", "", "옛 제목", "옛 본문"]);
    expect(out).toContain("새 제목");
    expect(out).toContain("옛 본문");
    expect(out).not.toContain("옛 제목");
  });

  test("맞지 않는 긴 HTML 문서도 빨리 끝난다", () => {
    const longMismatch = `<table><tbody>${"<tr><td>가</td><td>나</td></tr>".repeat(1500)}</tbody></table>`;
    const started = Date.now();
    expect(readDocResponseSlotValues(HTML_TEMPLATE, longMismatch)).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });

  test("양식에 없는 칸 이름의 글은 다른 빈칸에 넣지 않는다(이름 없는 칸·칸마다 하나씩은 순서대로)", () => {
    const slots = [{ label: "경유", raw: "" }, { label: "빈칸", raw: "" }];
    expect(mapSlotFillsToValues(slots, [{ key: "(제목)", value: "새 제목" }, { key: "(본문)", value: "새 본문" }, { key: "(금액)", value: "5,000원" }])).toEqual([null, null]);
    expect(mapSlotFillsToValues(slots, [{ key: "(작성)", value: "가" }])).toEqual(["가", null]);
    expect(mapSlotFillsToValues(slots, [{ key: "경유 :", value: "나" }, { key: "로고", value: "다" }])).toEqual(["나", "다"]);
  });
});

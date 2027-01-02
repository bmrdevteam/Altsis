import {
  nextCanvasLabel,
  nextFieldLabel,
  fieldTypeLabel, labelAfterTypeChange } from "./formFieldLabel";

describe("nextFieldLabel", () => {
  test("uses the type label when unused", () => {
    expect(nextFieldLabel("text", [])).toBe("단답형");
    expect(nextFieldLabel("content", ["질문"])).toBe("안내 문서");
  });

  test("appends 2, 3, … when the base label is taken", () => {
    expect(nextFieldLabel("text", ["단답형"])).toBe("단답형 2");
    expect(nextFieldLabel("text", ["단답형", "단답형 2"])).toBe("단답형 3");
    expect(nextFieldLabel("text", [" 단답형 "])).toBe("단답형 2");
  });

  test("does not skip to a gap after a higher number only", () => {
    expect(nextFieldLabel("radio", ["객관식 2"])).toBe("객관식");
  });

  test("covers all field type labels", () => {
    expect(fieldTypeLabel("docResponse")).toBe("응답 문서");
    expect(fieldTypeLabel("approval")).toBe("승인");
    expect(fieldTypeLabel("circulation")).toBe("회람");
    expect(fieldTypeLabel("aiChat")).toBe("AI 챗봇");
    expect(fieldTypeLabel("multiSelect")).toBe("체크박스");
    expect(fieldTypeLabel("checkbox")).toBe("체크박스");
    expect(fieldTypeLabel("signature")).toBe("서명");
    expect(fieldTypeLabel("drawing")).toBe("손그림");
    expect(fieldTypeLabel("location")).toBe("위치");
  });
});

describe("nextCanvasLabel", () => {
  test("numbers canvas items like other fields", () => {
    expect(nextCanvasLabel([])).toBe("캔버스");
    expect(nextCanvasLabel(["캔버스"])).toBe("캔버스 2");
  });
});

test("종류를 바꾸면 손대지 않은 기본 이름만 새 종류의 이름이 된다", () => {
  expect(labelAfterTypeChange({ type: "text", label: "단답형 2" }, "approval", ["단답형"])).toBe("승인");
  expect(labelAfterTypeChange({ type: "text", label: "" }, "approval", ["승인"])).toBe("승인 2");
  expect(labelAfterTypeChange({ type: "text", label: "책 이름" }, "textarea", [])).toBe("책 이름");
});

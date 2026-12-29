import i18n from "i18n";
import { shownStepLabel } from "./approvalStepLabel";
import { defaultApprovalLine } from "./approvalLine";
import { defaultApprovalStepLabel } from "./formApprovalGroup";

afterEach(() => i18n.changeLanguage("ko"));

describe("한국어 화면: 글자 그대로", () => {
  test("기본 이름·지은 이름·빈 이름", () => {
    for (const label of ["1차 승인", "2차 승인", "12차 승인", "01차 승인", "부장", "최종 승인", "2차 승인 (교감)", "차 승인", "2차승인", " 2차 승인"]) {
      expect(shownStepLabel(label)).toBe(label);
    }
    expect(shownStepLabel("")).toBe("");
    expect(shownStepLabel(undefined)).toBe("");
    expect(shownStepLabel(null)).toBe("");
  });

  test("영어 화면에서 저장된 기본 이름은 한국어로", () => {
    expect(shownStepLabel("Approval step 2")).toBe("2차 승인");
    expect(shownStepLabel("Approval step two")).toBe("Approval step two");
  });
});

describe("영어 화면", () => {
  beforeEach(() => i18n.changeLanguage("en"));

  test("순서로 붙인 기본 이름만 영어로", () => {
    expect(shownStepLabel("1차 승인")).toBe("Approval step 1");
    expect(shownStepLabel("12차 승인")).toBe("Approval step 12");
    expect(shownStepLabel(defaultApprovalLine().steps[0].label)).toBe("Approval step 1");
    expect(shownStepLabel(defaultApprovalStepLabel(1))).toBe("Approval step 2");
    expect(shownStepLabel("Approval step 3")).toBe("Approval step 3");
  });

  test("사용자가 지은 이름은 그대로", () => {
    for (const label of ["부장", "최종 승인", "2차 승인 (교감)", "차 승인", "2차승인", "교감 2차 승인", "Head teacher", "Step 2"]) {
      expect(shownStepLabel(label)).toBe(label);
    }
    expect(shownStepLabel(undefined)).toBe("");
  });
});

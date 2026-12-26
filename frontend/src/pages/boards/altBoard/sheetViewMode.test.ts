import { TAltForm } from "types/altForm";
import {
  availableViewModes,
  deepLinkViewMode,
  defaultViewMode,
  readStoredViewMode,
  writeStoredViewMode,
} from "./sheetViewMode";

const form = (types: string[]) =>
  ({
    _id: "f1",
    fields: types.map((type, i) => ({ _id: `c${i}`, type, label: type })),
  } as unknown as TAltForm);

describe("sheetViewMode", () => {
  beforeEach(() => localStorage.clear());

  test("결재 양식은 고른 적이 없으면 결재 보기로 연다", () => {
    expect(defaultViewMode(form(["text", "approval"]))).toBe("approval");
    expect(defaultViewMode(form(["text"]))).toBe("doc");
    expect(defaultViewMode(undefined)).toBe("doc");
  });

  test("딥링크: 결재 양식은 팝업(결재 보기), 편집은 문서 보기", () => {
    expect(deepLinkViewMode(form(["approval"]))).toBe("approval");
    expect(deepLinkViewMode(form(["approval"]), true)).toBe("doc");
    expect(deepLinkViewMode(form(["text"]))).toBe("doc");
  });

  test("보기 전환에는 그 활동에서 쓸 수 있는 보기만 늘 같은 순서로 나온다", () => {
    const none = { approval: false, timetable: false, aiChat: false };
    expect(availableViewModes(none)).toEqual(["table", "doc", "summary"]);
    expect(availableViewModes({ ...none, approval: true })).toEqual([
      "table",
      "doc",
      "approval",
      "summary",
    ]);
    expect(
      availableViewModes({ approval: true, timetable: true, aiChat: true })
    ).toEqual(["table", "doc", "approval", "summary", "timetable", "aiChat"]);
  });

  test("고른 보기를 양식별로 기억한다", () => {
    expect(readStoredViewMode("f1")).toBeNull();
    writeStoredViewMode("f1", "table");
    expect(readStoredViewMode("f1")).toBe("table");
    localStorage.setItem("altSheet_f1_viewMode", "모름");
    expect(readStoredViewMode("f1")).toBeNull();
  });
});

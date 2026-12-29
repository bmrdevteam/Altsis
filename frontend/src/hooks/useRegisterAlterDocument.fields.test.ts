import { documentFields, SELECTED_FIELD } from "./useRegisterAlterDocument";

jest.mock("components/markdown/canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

describe("documentFields", () => {
  test("본문이 없으면 아무 칸도 싣지 않는다", () => {
    expect(documentFields("", "고른 글")).toEqual({});
  });

  test("고른 것이 없으면 본문만 싣는다", () => {
    expect(documentFields("본문 글", "")).toEqual({ 본문: "본문 글" });
  });

  test("고른 부분을 본문보다 앞에 싣는다", () => {
    const fields = documentFields("# 안내\n\n둘째 문단입니다", "둘째 문단");
    expect(Object.keys(fields)).toEqual([SELECTED_FIELD, "본문"]);
    expect(fields[SELECTED_FIELD]).toBe("둘째 문단");
  });

  test("본문에 없는 글은 싣지 않는다", () => {
    expect(documentFields("본문 글", "다른 편집기에서 고른 글")).toEqual({
      본문: "본문 글",
    });
  });

  test("칸 이름은 서버가 받는 길이(60자) 안이다", () => {
    expect(SELECTED_FIELD.length).toBeLessThanOrEqual(60);
  });
});

import { plainSetupWord, setupLineText } from "./setupWords";

describe("설정 말을 쉬운 말로", () => {
  test("저장된 표시값을 화면에서만 바꾼다", () => {
    expect(plainSetupWord("다듬기")).toBe("있는 내용 다듬기");
    expect(plainSetupWord("새 작성")).toBe("새로 쓰기");
    expect(plainSetupWord("필드 4")).toBe("4칸");
    expect(plainSetupWord("필드")).toBe("칸 수");
    expect(plainSetupWord("작성 방식")).toBe("쓰는 방식");
  });

  test("모르는 말과 숫자가 아닌 필드 말은 그대로 둔다", () => {
    expect(plainSetupWord("빈 칸만")).toBe("빈 칸만");
    expect(plainSetupWord("필드 여러 개")).toBe("필드 여러 개");
  });

  test("한 줄로 잇는다", () => {
    expect(setupLineText("양식 응답 쓰기", ["다듬기", "필드 4", "빈 칸만"])).toBe(
      "양식 응답 쓰기 · 있는 내용 다듬기 · 4칸 · 빈 칸만"
    );
  });
});

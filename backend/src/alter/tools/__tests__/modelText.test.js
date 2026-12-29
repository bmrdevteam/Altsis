import { normalizeModelArgs, unescapeModelText } from "../lib/modelText.js";

describe("모델 인자의 글자 그대로 「\\n」(#1270)", () => {
  it("번호 목록 본문을 줄바꿈으로 바꾼다", () => {
    expect(unescapeModelText("1. 명단\\n2. 물\\n3. 간식")).toBe("1. 명단\n2. 물\n3. 간식");
    expect(unescapeModelText("첫 줄\\r\\n- 둘째")).toBe("첫 줄\n- 둘째");
  });

  it("진짜 줄바꿈이 있거나 코드 설명이면 그대로 둔다", () => {
    expect(unescapeModelText("한 줄\n둘째 \\n2")).toBe("한 줄\n둘째 \\n2");
    expect(unescapeModelText("print('\\n')")).toBe("print('\\n')");
    expect(unescapeModelText("path C:\\new")).toBe("path C:\\new");
  });

  it("중첩 인자 전체에 적용하고 문자열 아닌 값은 그대로", () => {
    expect(normalizeModelArgs({ content: "가\\n나", entries: [{ text: "1\\n2" }], n: 3, ok: true })).toEqual({
      content: "가\n나",
      entries: [{ text: "1\n2" }],
      n: 3,
      ok: true,
    });
  });

  it("빈 칸(null·undefined)은 빼서 optional 스키마가 받게 한다(#1520: 카드 입력이 DB에서 null이 됨)", () => {
    expect(normalizeModelArgs({ title: "설문", publish: null, due: undefined, fields: [{ label: "a", required: null }] })).toEqual({
      title: "설문",
      fields: [{ label: "a" }],
    });
  });
});

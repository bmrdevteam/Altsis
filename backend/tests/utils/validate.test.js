import { validate } from "../../src/utils/validate.js";

describe("validate", () => {
  test("맞는 글자는 통과한다", () => {
    expect(validate("email", "a@b.co")).toBe(true);
    expect(validate("tel", "010-1234-5678")).toBe(true);
    expect(validate("academyId", "byeolmuri")).toBe(true);
  });

  test.each([
    [["a@b.co"]],
    [{ toString: () => "a@b.co" }],
    [{ $regex: "." }],
    [12345678],
    [""],
    [null],
    [undefined],
  ])("글자가 아니거나 빈 값(%p)은 형식이 맞아 보여도 거부한다", (value) => {
    expect(validate("email", value)).toBe(false);
    expect(validate("academyId", value)).toBe(false);
  });
});

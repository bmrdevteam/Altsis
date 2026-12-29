import { fileNameOf } from "./fileName";

test("파일 이름에 못 쓰는 글자를 뺀다", () => {
  expect(fileNameOf('1/2 "계획"', "시트", "xlsx")).toBe("1 2 계획.xlsx");
  expect(fileNameOf("  ", "홈페이지", "html")).toBe("홈페이지.html");
});

/** 자료 목록(#2386)의 파일 유형: 파일 이름 확장자로 나눈다. */
import { MATERIAL_FILE_TYPES, fileTypeOf, fileTypePattern } from "../../src/services/materialFileTypes.js";

test("names a type from the extension, whatever its case", () => {
  expect(fileTypeOf("사진.JPG")).toBe("image");
  expect(fileTypeOf("안내문.pdf")).toBe("pdf");
  expect(fileTypeOf("회의록.hwp")).toBe("doc");
  expect(fileTypeOf("시간표.xlsx")).toBe("sheet");
  expect(fileTypeOf("발표.pptx")).toBe("slide");
});

test("anything else is other: unknown extension, no extension, a dot only in a folder-like prefix", () => {
  expect(fileTypeOf("자료.zip")).toBe("other");
  expect(fileTypeOf("README")).toBe("other");
  expect(fileTypeOf("v1.2/메모")).toBe("other");
  expect(fileTypeOf("")).toBe("other");
  expect(fileTypeOf(undefined)).toBe("other");
});

test("each type's pattern accepts exactly the names of that type", () => {
  const names = ["사진.JPG", "안내문.pdf", "회의록.hwp", "시간표.xlsx", "발표.pptx", "자료.zip", "README", "pdf 모음.zip", "보고서.pdf.hwp"];
  for (const type of MATERIAL_FILE_TYPES) {
    const pattern = fileTypePattern(type);
    expect(names.filter((name) => pattern.test(name))).toEqual(names.filter((name) => fileTypeOf(name) === type));
  }
});

test("a kind that is not a file type has no pattern", () => {
  expect(fileTypePattern("all")).toBeNull();
  expect(fileTypePattern("file")).toBeNull();
  expect(fileTypePattern("response")).toBeNull();
});

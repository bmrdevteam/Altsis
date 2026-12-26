import { TAiLibraryItem } from "types/schools";
import { hasNoText, instructionUsage, isPlainFileText, libraryErrorText, safeFileName, textBlocks, withoutExtension } from "./libraryFiles";

const item = (over: Partial<TAiLibraryItem>): TAiLibraryItem => ({ _id: "1", school: "s", kind: "learning", title: "규정", content: "", ...over });

test("읽은 글자가 없는 파일을 가린다: 스캔한 PDF는 몇 글자만 나오기도 한다", () => {
  expect(hasNoText(item({ fileKey: "k", fileName: "스캔.pdf", content: "1" }))).toBe(true);
  expect(hasNoText(item({ fileKey: "k", fileName: "공문.hwp", content: "짧은 글" }))).toBe(false);
  expect(hasNoText(item({ content: "" }))).toBe(false);
});

test("파일에서 뽑은 줄글만 글 칸에서 고친다", () => {
  expect(isPlainFileText(item({ fileKey: "k", fileName: "규정.pdf", content: "구분\t신청" }))).toBe(true);
  expect(isPlainFileText(item({ fileKey: "k", fileName: "규정.md", content: "# 제목" }))).toBe(false);
  expect(isPlainFileText(item({ fileKey: "k", fileName: "규정.pdf", content: "<table><tr></tr></table>" }))).toBe(false);
  expect(isPlainFileText(item({ content: "글" }))).toBe(false);
});

test("탭이 든 줄이 이어지면 표, 한 줄뿐이면 글이다", () => {
  expect(textBlocks("제2조\n구분\t신청\n가족 여행\t3일 전\n끝")).toEqual([
    { text: "제2조" },
    { rows: [["구분", "신청"], ["가족 여행", "3일 전"]] },
    { text: "끝" },
  ]);
  expect(textBlocks("이름\t홍길동\n끝")).toEqual([{ text: "이름\t홍길동\n끝" }]);
});

test("스킬마다 학교 공식 지침의 길이를 합한다(고치는 항목은 지금 글로 센다)", () => {
  const items = [
    item({ _id: "a", kind: "instruction", title: "가", content: "x".repeat(100), skillTags: ["document-draft"] }),
    item({ _id: "me", kind: "instruction", title: "나", content: "x".repeat(999), skillTags: ["document-draft"] }),
    item({ _id: "p", kind: "instruction", visibility: "personal", title: "다", content: "x".repeat(100), skillTags: ["document-draft"] }),
    item({ _id: "l", kind: "learning", title: "라", content: "x".repeat(100), skillTags: ["document-draft"] }),
  ];
  expect(instructionUsage(items, { itemId: "me", title: "나", content: "y".repeat(10), skillTags: ["document-draft", "chat"] })).toEqual([
    { skill: "document-draft", used: 106 + 16, max: 2400 },
    { skill: "chat", used: 16, max: 8000 },
  ]);
});

test("파일 이름을 다듬는다", () => {
  expect(withoutExtension("공문서 작성 매뉴얼 (1).pdf")).toBe("공문서 작성 매뉴얼 (1)");
  expect(withoutExtension(".md")).toBe(".md");
  expect(safeFileName('기안/영수증: "제출"')).toBe("기안 영수증 제출");
});

test("자리가 없는 스킬은 이름을 붙여 알린다", () => {
  const err = { response: { status: 400, data: { message: "한 스킬에는 20개까지 연결할 수 있습니다.", code: "LIBRARY_SKILL_FULL", skill: "document-draft", params: { n: 20 } } } };
  expect(libraryErrorText(err)).toContain("「문서」");
  expect(libraryErrorText({ response: { status: 400, data: { message: "잠긴 파일입니다.", code: "EXTRACT_LOCKED" } } })).toBe("잠긴 파일입니다.");
});

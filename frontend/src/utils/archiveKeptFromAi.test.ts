import { archiveLabelOf, keptFromAiLabels, showsKeptRecords, skipForAlter } from "./archiveKeptFromAi";
import { readOpenPopupSnapshot, readScreenSnapshot } from "./alterScreenText";

const form = (location: string) => ({ data: [{ type: "table", data: { table: [[{ dataText: ["글", { tag: "DATA", location }] }]] } }] });

test("막아 둔 항목의 이름만 고른다. 값이 없는 예전 항목은 보낸다", () => {
  expect(keptFromAiLabels([{ label: "상담", keepFromAi: true }, { label: "독서", keepFromAi: false }, { label: "봉사" }])).toEqual(["상담"]);
  expect(keptFromAiLabels(undefined)).toEqual([]);
});

test("연결 경로에서 기록 항목을 읽는다", () => {
  expect(archiveLabelOf("s//archive//상담//내용[합산]")).toBe("상담");
  expect(archiveLabelOf("s//evaluation//상담")).toBe("");
  expect(archiveLabelOf(null)).toBe("");
});

test("양식의 칸이나 표 반복에 막은 항목이 있는지 본다", () => {
  expect(showsKeptRecords(form("s//archive//상담//내용"), ["상담"])).toBe(true);
  expect(showsKeptRecords({ data: [{ data: { dataRepeat: { by: "s//archive//상담" } } }] }, ["상담"])).toBe(true);
  expect(showsKeptRecords(form("s//archive//독서//책"), ["상담"])).toBe(false);
  expect(showsKeptRecords(form("s//archive//상담//내용"), [])).toBe(false);
  expect(showsKeptRecords(undefined, ["상담"])).toBe(false);
});

test("뺀 자리는 글자와 입력 칸, 그 안의 팝업까지 읽지 않고 까닭만 남긴다", () => {
  document.body.innerHTML = '<div id="content"><p>목록</p><section><p>비밀 글</p><input aria-label="내용" value="비밀 값" /><div data-editor-popup><p>비밀 창</p></div></section></div>';
  const attrs = skipForAlter(true);
  document.querySelector("section")!.setAttribute("data-alter-skip", attrs["data-alter-skip"]!);
  const read = JSON.stringify(readScreenSnapshot());
  expect(read).toContain("목록");
  expect(read).toContain("보내지 않기로 한 기록 항목");
  expect(read).not.toContain("비밀");
  expect(readOpenPopupSnapshot()).toBeNull();
  expect(skipForAlter(false)).toEqual({});
});

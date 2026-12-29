/** 내려받은 뒤에 쓴 기록은 예전 엑셀을 올려도 지워지지 않는다. */
import * as xlsx from "xlsx";
import { diffRows, diffObject, ROW_ID } from "./archiveChanges";
import { mergeArchiveFile, originSheet, readArchiveFile, ArchiveFile } from "./archiveExcelFile";

const FIELDS = [
  { label: "날짜", type: "input" },
  { label: "내용", type: "input" },
  { label: "사진", type: "file-image" },
] as any;
const row = (id: string, rowId: string, 날짜: string, 내용: string) => ({ _id: id, [ROW_ID]: rowId, 날짜, 내용 });
const photo = { key: "a.png" };

/** 내려받기 → (고치기) → 올리기를 실제 엑셀 파일로 한 번 돈다. */
const roundTrip = (rows: any[], students: string[], change: (lines: any[]) => any[] = (lines) => lines, label = "봉사활동") => {
  const book = xlsx.utils.book_new();
  const lines = rows.map((one) => ({ "#_id": one._id, "#_row": one[ROW_ID], 날짜: one.날짜, 내용: one.내용 }));
  xlsx.utils.book_append_sheet(book, xlsx.utils.json_to_sheet([{ "#_id": "", 날짜: "문자열" }, ...change(lines)]), label);
  const origin = originSheet(label, rows, students, FIELDS);
  xlsx.utils.book_append_sheet(book, xlsx.utils.json_to_sheet(origin.data, { header: origin.header }), origin.title);
  return xlsx.read(xlsx.write(book, { type: "array", bookType: "xlsx" }), { type: "array" });
};
const fileOf = (...args: Parameters<typeof roundTrip>) => readArchiveFile(roundTrip(...args), "봉사활동", FIELDS) as ArchiveFile;

const old = [row("s1", "a", "3/1", "청소"), row("s1", "b", "4/1", "급식")];

test("내려받은 뒤에 더한 줄과 다른 학생의 줄은 남고, 파일에서 고친 칸과 지운 줄만 바뀐다", () => {
  const file = fileOf(old, ["s1", "s2"], ([first]) => [{ ...first, 내용: "교실 청소" }]);
  const live = [...old, row("s1", "c", "5/1", "그새 쓴 줄"), row("s2", "d", "5/2", "새로 생긴 줄"), row("s3", "e", "5/3", "파일에 없던 학생")];
  const merged = mergeArchiveFile("array", file, live, FIELDS);
  expect(diffRows(merged.base, merged.rows, FIELDS)).toMatchObject({
    edited: [{ rowId: "a", values: { 내용: "교실 청소" } }],
    added: [],
    removed: [{ rowId: "b", base: { 내용: "급식" } }],
  });
});

test("같은 칸을 그새 다른 사람이 고쳤으면 내려받을 때의 값과 함께 보내 저장할 때 묻게 한다", () => {
  const file = fileOf(old, ["s1"], ([first]) => [{ ...first, 내용: "내 글" }]);
  const live = [row("s1", "a", "3/1", "먼저 저장된 글"), row("s1", "b", "4/1", "그새 고친 줄")];
  const merged = mergeArchiveFile("array", file, live, FIELDS);
  expect(diffRows(merged.base, merged.rows, FIELDS)).toMatchObject({
    edited: [{ rowId: "a", base: { 내용: "청소" }, values: { 내용: "내 글" } }],
    removed: [{ rowId: "b", base: { 내용: "급식" } }],
  });
});

test("아무것도 고치지 않은 예전 파일은 아무것도 바꾸지 않는다. 사진도 그대로다", () => {
  const live = [{ ...old[0], 내용: "그새 고침", 사진: photo }, old[1], row("s1", "c", "5/1", "새 줄")];
  const merged = mergeArchiveFile("array", fileOf(old, ["s1"]), live, FIELDS);
  expect(diffRows(merged.base, merged.rows, FIELDS)).toBeNull();
  expect(merged.rows[0]).toMatchObject({ 내용: "그새 고침", 사진: photo });
});

test("파일에서 더한 줄은 더하고, 바꾼 줄 차례는 차례로 보낸다", () => {
  const added = mergeArchiveFile("array", fileOf(old, ["s1"], (lines) => [...lines, { "#_id": "s1", 날짜: "6/1", 내용: "도서" }]), old, FIELDS);
  expect(diffRows(added.base, added.rows, FIELDS)).toMatchObject({ edited: [], removed: [], added: [{ values: { 내용: "도서" } }] });
  const moved = mergeArchiveFile("array", fileOf(old, ["s1"], (lines) => [...lines].reverse()), old, FIELDS);
  expect(diffRows(moved.base, moved.rows, FIELDS)).toMatchObject({ edited: [], added: [], removed: [], order: ["b", "a"] });
});

test("단일 기록도 파일에서 고친 칸만 바뀐다", () => {
  const before = [{ _id: "s1", 날짜: "3/1", 내용: "처음" }];
  const file = fileOf(before, ["s1"], ([first]) => [{ ...first, 날짜: "3/2" }]);
  const merged = mergeArchiveFile("object", file, [{ _id: "s1", 날짜: "3/1", 내용: "그새 쓴 글" }, { _id: "s2", 내용: "다른 학생" }], FIELDS);
  expect(merged.rows).toMatchObject([{ 날짜: "3/2", 내용: "그새 쓴 글" }, { 내용: "다른 학생" }]);
  expect(diffObject(merged.base[0], merged.rows[0], FIELDS)?.edited).toEqual([{ base: { 날짜: "3/1" }, values: { 날짜: "3/2" } }]);
});

test("원본이 없는 예전 파일과 다른 항목의 파일은 받지 않는다", () => {
  const book = roundTrip(old, ["s1"]);
  expect(readArchiveFile(book, "상담", FIELDS)).toBe("otherItem");
  expect(readArchiveFile({ ...book, Sheets: { 봉사활동: book.Sheets.봉사활동 }, SheetNames: ["봉사활동"] }, "봉사활동", FIELDS)).toBe("noOrigin");
});

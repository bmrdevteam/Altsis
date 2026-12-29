import _ from "lodash";
import * as xlsx from "xlsx";
import { TSchoolFormArchiveField } from "types/schools";
import { applyExcelObjects, EXCEL_ROW_COLUMN, isFile, matchExcelRows, ROW_ID, takeIncoming, takeIncomingRows } from "./archiveChanges";

/**
 * 기록 엑셀 파일의 모양과, 올린 파일을 지금 기록에 합치는 규칙.
 *
 * 파일에는 내려받을 때의 기록(원본 시트)이 숨은 시트로 함께 들어 있다. 올리면 원본과 견줘 파일에서 고친 것만 지금 기록에 얹는다.
 * 원본이 없으면 파일에 없는 줄이 「지운 줄」인지 「내려받은 뒤에 생긴 줄」인지 알 수 없어, 그새 쓴 기록을 지우게 된다.
 */

type Row = Record<string, any>;
type Kind = "array" | "object";
type Fields = TSchoolFormArchiveField[];
export type ArchiveFile = { rows: Row[]; origin: Row[]; studentIds: string[] };
export type ArchiveFileProblem = "noOrigin" | "otherItem";

const ORIGIN_SHEET = "원본";
/** 원본 시트의 첫 줄: 어느 항목의 파일인지와 내려받은 학생들 */
const ITEM_COLUMN = "#항목";
const ID_COLUMN = "#_id";

const textFields = (fields: Fields) => fields.filter((field) => !isFile(field)).map((field) => field.label);

/** 내려받는 파일에 넣을 원본 시트. 학생마다 줄 하나 이상이 있어, 기록이 없던 학생도 남는다. */
export const originSheet = (label: string, rows: Row[], studentIds: string[], fields: Fields) => ({
  title: ORIGIN_SHEET,
  hidden: true,
  header: [ITEM_COLUMN, ID_COLUMN, EXCEL_ROW_COLUMN, ...textFields(fields)],
  data: [
    ...studentIds.map((id) => ({ [ITEM_COLUMN]: label, [ID_COLUMN]: id })),
    ...rows.map((row) => ({ ..._.pick(row, textFields(fields)), [ID_COLUMN]: row._id, [EXCEL_ROW_COLUMN]: row[ROW_ID] })),
  ],
});

const readSheet = (book: xlsx.WorkBook, name?: string): Row[] => (name && book.Sheets[name] ? xlsx.utils.sheet_to_json(book.Sheets[name]) : []);
const cellsOf = (line: Row, fields: Fields): Row => ({
  _id: line[ID_COLUMN],
  [ROW_ID]: line[EXCEL_ROW_COLUMN],
  ..._.pick(line, textFields(fields)),
});

/** 올린 파일을 읽는다. 원본 시트가 없거나 다른 항목의 파일이면 까닭을 돌려준다. */
export const readArchiveFile = (book: xlsx.WorkBook, label: string, fields: Fields): ArchiveFile | ArchiveFileProblem => {
  const lines = readSheet(book, ORIGIN_SHEET);
  const heads = lines.filter((line) => line[ITEM_COLUMN] !== undefined);
  if (!heads.length) return "noOrigin";
  if (String(heads[0][ITEM_COLUMN]) !== label) return "otherItem";
  // 첫 시트의 첫 자료 줄은 칸의 형식을 설명한다.
  const rows = readSheet(book, book.SheetNames[0]).slice(1);
  return {
    rows: rows.filter((line) => line[ID_COLUMN]).map((line) => cellsOf(line, fields)),
    origin: lines.filter((line) => line[ITEM_COLUMN] === undefined).map((line) => cellsOf(line, fields)),
    studentIds: heads.map((line) => String(line[ID_COLUMN])),
  };
};

/** 파일에서 줄 차례를 바꿨으면 그 차례로 잇는다. 파일에 없던 줄은 뒤에 둔다. */
const inFileOrder = (rows: Row[], origin: Row[], edited: Row[]) => {
  const ids = (list: Row[]) => list.map((row) => row[ROW_ID]);
  const kept = ids(edited).filter((id) => ids(origin).includes(id));
  if (_.isEqual(kept, ids(origin).filter((id) => kept.includes(id)))) return rows;
  const place = new Map(ids(edited).map((id, index) => [id, index]));
  return _.sortBy(rows, (row) => place.get(row[ROW_ID]) ?? edited.length);
};

/**
 * 올린 파일의 고침을 지금 기록(base)에 얹는다.
 * 내려받은 뒤에 다른 사람이 쓴 칸과 줄은 남고, 같은 칸을 둘이 고쳤으면 저장할 때 묻는다(ArchiveConflictPopup).
 * 파일에 없던 학생은 그대로다.
 */
export const mergeArchiveFile = (kind: Kind, file: ArchiveFile, base: Row[], fields: Fields): { rows: Row[]; base: Row[] } => {
  const fileLabels = fields.filter(isFile).map((field) => field.label);
  const keyOf = (row: Row) => `${row._id}:${row[ROW_ID] ?? ""}`;
  const liveBy = _.keyBy(base, keyOf);
  // 파일·사진 칸은 엑셀에 없다. 지금 것을 넣어 「지운 것」으로 보이지 않게 한다.
  const origin = file.origin.map((row) => ({ ..._.pick(liveBy[keyOf(row)], fileLabels), ...row }));
  const edited = (kind === "array" ? matchExcelRows : applyExcelObjects)(file.rows, origin, fields);
  const [liveOf, originOf, editedOf] = [base, origin, edited].map((rows) => _.groupBy(rows, "_id"));

  const parts = _.uniq([...base, ...edited].map((row) => row._id)).map((id) => {
    const live = liveOf[id] ?? [];
    if (!file.studentIds.includes(id)) return { rows: live, base: live };
    if (kind === "object") {
      if (!live[0] || !originOf[id] || !editedOf[id]) return { rows: live, base: live };
      const merged = takeIncoming(live[0], originOf[id][0], editedOf[id][0], fields);
      return { rows: [merged.row], base: [merged.base] };
    }
    const merged = takeIncomingRows(live, originOf[id] ?? [], editedOf[id] ?? [], fields);
    return { ...merged, rows: inFileOrder(merged.rows, originOf[id] ?? [], editedOf[id] ?? []) };
  });
  return { rows: parts.flatMap((part) => part.rows), base: parts.flatMap((part) => part.base) };
};

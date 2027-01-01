/**
 * 기본 템플릿의 출력 양식을 만드는 블록 도구(#2809). 편집기가 읽는 모양(frontend/src/editor/types)을 그대로 만든다.
 *
 * 문서 그리기(frontend/src/editor/parser/blocks/ParsedTableBlock.tsx)를 읽어 정한 규칙:
 *  - 한 벌 기록 양식(dataType "object")의 칸은 반복 없이 `학교//archive//양식//칸` 경로 전체로 읽힌다.
 *  - 여러 줄 기록 양식(dataType "array")과 평가는 표의 반복(`dataRepeat.by`)으로만 읽히고, 반복 줄의 자료 칸은 경로의 **마지막 조각**만 쓴다.
 *  - 반복 줄 뒤에 다른 줄을 두면 병합 추적이 겹쳐 그 줄의 칸이 사라질 수 있다. 그래서 반복 줄은 늘 표의 마지막 줄이고,
 *    합계처럼 한 번만 보일 줄은 `max: 1`인 표를 따로 둔다.
 *  - `[합산]`·`[누계합산]`은 반복 줄에서만 셈해진다(기록 양식 칸의 total·runningTotal 설정이 있어야 한다).
 * 번호(id)는 차례대로 붙여, 다시 만들어도 파일이 같다. DB를 읽거나 쓰지 않는다.
 */
import { SCHOOL_ID_PLACEHOLDER } from "./constants.js";

/** 머리 칸 배경. 기존 기본 템플릿(시간표·강의계획서)과 같은 값이다. */
const HEAD_BACKGROUND = "#f1f2f4";
/** 표의 선. 활동의 출력 문서(output.module.scss)와 같은 진하기 */
const LINE = "#444444";

export const archivePath = (form, field) => `${SCHOOL_ID_PLACEHOLDER}//archive//${form}${field === undefined ? "" : `//${field}`}`;
export const evaluationPath = (key) => `${SCHOOL_ID_PLACEHOLDER}//evaluation${key === undefined ? "" : `//${key}`}`;

/** 발급 정보: `no`(문서 번호), `school`(학교 이름), `date`·`dateEn`(발급한 날), `sign//직인`(서명 그림). 발급할 때 채워진다 */
export const issuePath = (field) => `${SCHOOL_ID_PLACEHOLDER}//issue//${field}`;

/** 머리 칸 */
export const head = (text, extra = {}) => ({ type: "paragraph", data: { text }, isHeader: true, align: "center", fontWeight: 600, backgroundColor: HEAD_BACKGROUND, ...extra });
/** 글 칸 */
export const text = (value = "", extra = {}) => ({ type: "paragraph", data: { text: value }, ...extra });
/** 병합에 가려지는 빈 칸. 편집기는 병합한 자리에도 칸을 둔다. */
export const blank = () => text("");
/**
 * 자료 칸. 조각은 글이거나 `{ location }`(자료 경로)이거나 `"\n"`(줄 바꿈)이다.
 * @param {(string | { location: string })[] | string} pieces 경로 하나만 주면 그 자료 하나
 */
export const data = (pieces, extra = {}) => ({
  type: "data",
  data: { text: "" },
  dataText: (Array.isArray(pieces) ? pieces : [{ location: pieces }]).map((piece) => (piece === "\n" ? { tag: "BR" } : typeof piece === "string" ? piece : { tag: "DATA", location: piece.location })),
  ...extra,
});

/**
 * 블록 번호를 차례로 붙이는 도구.
 * @param {string} prefix 영문 세 글자. 양식마다 달라 블록 번호가 겹치지 않는다
 */
export const createBlocks = (prefix) => {
  let count = 0;
  const nextId = () => {
    count += 1;
    return `${prefix}${String(count).padStart(9, "0")}`;
  };

  /** 종이 테두리. 문서를 한 장으로 채우고 블록을 고르게 놓는다. 빈 설정({})은 DB가 지워 다시 적용할 때 다른 양식으로 보이므로 모양을 적는다 */
  const frame = (look = {}) => ({ id: nextId(), type: "frame", data: { line: "double", ...look } });
  /** 굵기와 색이 있는 구분선 */
  const rule = (look = {}) => ({ id: nextId(), type: "divider", data: look });

  const paragraph = (value, style = {}) => ({ id: nextId(), type: "paragraph", data: { text: value, ...style } });

  /**
   * 표 블록.
   * @param {{ columns: number[], rows: object[][], repeat?: string, max?: number, filters?: object[], orFilters?: object[], cellFilters?: object[], order?: string | string[], fontSize?: string, width?: number }} spec
   *   repeat: 반복할 자료 경로. 마지막 줄이 반복 줄이 된다. order: 그 칸 이름으로 오름차순(여럿이면 앞의 것부터)
   *   cellFilters: 조건이 어긋난 줄에서 `cell`의 값만 비운다(줄은 남는다). width: 종이 너비의 몇 %(좁은 블록은 나란히 선다)
   */
  const table = ({ columns, rows, repeat, max, filters, orFilters, cellFilters, order, fontSize, width, borderStyle, borderWidth, rowHeight }) => {
    const id = nextId();
    let cell = 0;
    const keyed = (list, mark) => list.map((one, index) => ({ key: `${id}-${mark}${index + 1}`, ...one }));
    const block = {
      id,
      type: "table",
      data: {
        columns,
        table: rows.map((row) => {
          if (row.length !== columns.length) throw new Error(`table ${id}: row has ${row.length} cells, expected ${columns.length}`);
          return row.map((one) => {
            cell += 1;
            return { id: `${id}-c${String(cell).padStart(11, "0")}`, ...(borderStyle === "none" ? {} : { borderColor: LINE }), ...one };
          });
        }),
        ...(fontSize ? { fontSize } : {}),
        ...(width ? { width } : {}),
        ...(rowHeight ? { rowHeight } : {}),
        ...(borderStyle ? { borderStyle, borderWidth } : {}),
      },
    };
    if (repeat) {
      block.data.dataRepeat = { by: repeat, index: rows.length - 1, max: max ?? 0 };
      if (filters?.length) block.data.dataFilter = keyed(filters, "f");
      if (orFilters?.length) block.data.dataOrFilter = keyed(orFilters, "o");
      if (cellFilters?.length) block.data.dataCellFilter = keyed(cellFilters, "e");
      if (order) block.data.dataOrder = keyed([order].flat().map((by) => ({ by, priority: "", order: "asc" })), "s");
    }
    return block;
  };

  /** 번호가 붙은 항목 제목 */
  const section = (title, style = {}) => paragraph(title, { fontSize: "16px", fontWeight: 600, ...style });
  /** 항목 안의 작은 제목 */
  const caption = (title) => paragraph(title, { fontSize: "14px", fontWeight: 600 });

  /**
   * 여러 줄 기록 양식 하나를 줄마다 반복하는 표: 머리 줄 + 반복 줄.
   * @param {string} form 기록 양식 이름
   * @param {{ head: string, field?: string, width?: number, align?: string }[]} cols field가 없으면 머리 글이 곧 칸 이름
   * @param {{ order?: string, fontSize?: string }} [options]
   */
  const recordTable = (form, cols, options = {}) =>
    table({
      columns: cols.map((col) => col.width ?? 1),
      rows: [cols.map((col) => head(col.head)), cols.map((col) => data(archivePath(form, col.field ?? col.head), col.align ? { align: col.align } : {}))],
      repeat: archivePath(form),
      ...options,
    });

  /**
   * 평가(수강 묶음)를 줄마다 반복하는 표.
   * @param {{ head: string, key?: string, pieces?: (string | { location: string })[], width?: number, align?: string }[]} cols
   *   key: 평가 줄의 칸 이름(`1학기/점수`). pieces: 한 칸에 여럿을 이어 쓸 때
   * @param {{ filters?: object[], orFilters?: object[], fontSize?: string }} [options]
   */
  const evaluationTable = (cols, options = {}) =>
    table({
      columns: cols.map((col) => col.width ?? 1),
      rows: [cols.map((col) => head(col.head)), cols.map((col) => data(col.pieces ?? evaluationPath(col.key), col.align ? { align: col.align } : {}))],
      repeat: evaluationPath(),
      ...options,
    });

  return { frame, rule, paragraph, table, section, caption, recordTable, evaluationTable };
};

/** 조건: 그 칸이 비어 있지 않은 줄만 */
export const notEmpty = (by) => ({ by, operator: "notEmpty", value: "" });
/** 조건: 그 칸이 값과 같은 줄만 */
export const equals = (by, value) => ({ by, operator: "===", value });
/** 조건: 그 칸이 값과 다른 줄만 */
export const differs = (by, value) => ({ by, operator: "!==", value });

/** 조건이 맞는 줄에서만 그 칸의 값을 보인다(`cellFilters`에 쓴다) */
export const showCellWhen = (cell, condition) => ({ ...condition, cell });

/** 출결 표의 묶음 머리(결석·지각·조퇴·결과 아래 질병·미인정·기타). */
export const ABSENCE_KINDS = Object.freeze(["질병", "미인정", "기타"]);

/**
 * 출결 표: 묶음 머리 두 줄 + 반복 줄.
 * @param {ReturnType<typeof createBlocks>} blocks
 * @param {{ form: string, grade: string, days: string, groups: { head: string, fieldOf: (kind: string) => string }[], note: { head: string, field: string }, order?: string }} spec
 */
export const attendanceTable = (blocks, { form, grade, days, groups, note, order }) => {
  const small = { fontSize: "10px" };
  const kinds = groups.flatMap((group) => ABSENCE_KINDS.map((kind) => ({ kind, field: group.fieldOf(kind) })));
  const tall = (value) => head(value, { rowSpan: 2 });
  return blocks.table({
    columns: [0.9, 1.3, ...kinds.map(() => 0.95), 2.4],
    rows: [
      [tall(grade), tall(days), ...groups.flatMap((group) => [head(group.head, { colSpan: ABSENCE_KINDS.length }), ...ABSENCE_KINDS.slice(1).map(blank)]), tall(note.head)],
      [blank(), blank(), ...kinds.map(({ kind }) => head(kind, small)), blank()],
      [data(archivePath(form, grade), { align: "center" }), data(archivePath(form, days), { align: "center" }), ...kinds.map(({ field }) => data(archivePath(form, field), { align: "center" })), data(archivePath(form, note.field))],
    ],
    repeat: archivePath(form),
    order,
    fontSize: "12px",
  });
};

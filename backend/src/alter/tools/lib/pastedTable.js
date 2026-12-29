/**
 * 이번 턴에 붙여 넣거나 첨부한 학생 표(CSV·탭으로 나뉜 엑셀 붙여넣기·마크다운 표)를 코드로 읽는다.
 *
 * 2026-12-12 평가·학습 자료 영역 점검: "이 표 수행평가에 넣어 줘"처럼 학생 수십 명의 값을 한꺼번에 넣는 일은
 * 화면의 CSV 가져오기로만 됐다. Alter 쪽에서는 첨부 글이 화면 메모(2,000자)로만 모델에 닿았고, 모델이 학생마다
 * 이름·항목·값을 옮겨 적어야 했다. 저가 모델은 긴 표에서 줄을 빠뜨리거나 값을 옆 학생에게 밀어 넣는다.
 * 그래서 표는 코드가 읽고, 모델은 "이 표를 넣어라"만 정한다(save_course_evaluations의 fromTable).
 *
 * 학생 열(이름·성명·학생·아이디·학번)이 있는 표만 학생 표로 본다. 글 속 쉼표 문장은 학생 열이 없어 표가 아니다.
 */

const MAX_ROWS = 500;
const CELL_MAX = 4000;

const STUDENT_NAME_RE = /^(학생\s*)?(이름|성명)$|^학생(\s*명)?$|^(student\s*)?name$|^student$/i;
const STUDENT_ID_RE = /^(학생\s*)?(아이디|id|학번|계정)$|^student\s*id$/i;
// 학생을 가리키는 데 쓰지 않는 흔한 열. 넣을 항목이 아니라 조용히 넘긴다.
const SKIP_HEADER_RE = /^(번호|no\.?|#|순번|연번|학년|반|성별|비고|메모|학교)$/i;

const clean = (value) => String(value ?? "").replace(/ /g, " ").trim();
const headerKey = (value) => clean(value).replace(/\s+/g, " ");

/** 따옴표를 아는 구분자 나누기. 따옴표 안의 줄바꿈·구분자는 칸 안의 글이다(세특 글이 여러 줄인 CSV). */
export const splitRecords = (text, delimiter) => {
  const records = [];
  let row = [];
  let cell = "";
  let quoted = false;
  let atStart = true;
  const src = String(text || "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && atStart) {
      quoted = true;
      atStart = false;
      continue;
    }
    if (ch === delimiter) {
      row.push(cell);
      cell = "";
      atStart = true;
      continue;
    }
    if (ch === "\n") {
      row.push(cell);
      records.push(row);
      row = [];
      cell = "";
      atStart = true;
      continue;
    }
    if (atStart && (ch === " " || ch === "\t") && ch !== delimiter) continue;
    cell += ch;
    atStart = false;
  }
  row.push(cell);
  records.push(row);
  return records.map((one) => one.map((value) => clean(value)));
};

/** 마크다운 표 줄(| a | b |). 구분 줄(|---|---|)은 뺀다. */
const markdownRecords = (text) =>
  String(text || "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .map((line) => (/^\|.*\|$/.test(line) ? line : line ? null : ""))
    .filter((line) => line === null || line === "" || !/^\|[\s:|-]+\|$/.test(line))
    .map((line) => (line ? line.slice(1, -1).split("|").map((cell) => clean(cell)) : [line ?? ""]));

const isBlank = (record) => record.every((cell) => !cell);

/** 머리줄 한 줄에서 학생 열을 찾는다. */
const studentColumns = (header) => {
  const name = header.findIndex((cell) => STUDENT_NAME_RE.test(headerKey(cell)));
  const id = header.findIndex((cell) => STUDENT_ID_RE.test(headerKey(cell)));
  return name < 0 && id < 0 ? null : { name, id };
};

/** 나눈 줄들에서 학생 표를 찾는다. 머리줄 뒤로 칸이 2개 이상인 줄이 이어지는 동안이 표다. */
const tablesIn = (records) => {
  const out = [];
  for (let i = 0; i < records.length; i += 1) {
    const header = records[i];
    if (header.length < 2) continue;
    const who = studentColumns(header);
    if (!who) continue;
    const rows = [];
    let badRows = 0;
    let j = i + 1;
    for (; j < records.length && rows.length < MAX_ROWS; j += 1) {
      const record = records[j];
      if (isBlank(record) || record.length < 2) break;
      if (record.length > header.length) {
        badRows += 1;
        continue;
      }
      rows.push(header.map((_, k) => String(record[k] ?? "").slice(0, CELL_MAX)));
    }
    if (rows.length) out.push({ header: header.map(headerKey), who, rows, badRows });
    i = j - 1;
  }
  return out;
};

/** 글 하나에서 학생 표 하나(가장 줄이 많은 것). 탭(엑셀 붙여넣기) → 마크다운 → 쉼표 순으로 본다. */
export const studentTableIn = (text) => {
  const src = String(text || "");
  if (!src.trim()) return null;
  const candidates = [];
  if (src.includes("\t")) candidates.push(...tablesIn(splitRecords(src, "\t")));
  if (src.includes("|")) candidates.push(...tablesIn(markdownRecords(src)));
  if (src.includes(",")) candidates.push(...tablesIn(splitRecords(src, ",")));
  if (!candidates.length) return null;
  return candidates.reduce((best, one) => (one.rows.length > best.rows.length ? one : best));
};

/**
 * 이번 턴의 학생 표. 첨부한 글 파일 → 이번 말 → 바로 앞 사용자 말 → 앞 턴에 첨부한 글 파일 순서.
 * 앞 턴 첨부(carried)는 서버가 다시 읽어 넘긴다(services/alterCarriedAttachments.js). 되물은 뒤 "수행평가"처럼 짧게 답해도 표가 남는다.
 * @returns {null | { source: string, header: string[], who: { name: number, id: number }, rows: string[][], badRows: number,
 *   columns: Array<{ index: number, header: string }>, students: Array<{ name: string, id: string, cells: string[] }> }}
 */
export const studentTableFrom = ({ message, attachments, history, carried } = {}) => {
  const sources = [];
  for (const one of Array.isArray(attachments) ? attachments : []) {
    if (one?.kind === "text" && typeof one.text === "string") sources.push({ source: `첨부 「${clean(one.name).slice(0, 60) || "파일"}」`, text: one.text });
  }
  sources.push({ source: "이번 말에 붙여 넣은 표", text: message });
  const lastUser = (Array.isArray(history) ? history : []).filter((row) => row?.role === "user").slice(-1)[0];
  if (lastUser) sources.push({ source: "바로 앞 말에 붙여 넣은 표", text: lastUser.content });
  for (const one of Array.isArray(carried) ? carried : []) {
    if (one?.kind === "text" && typeof one.text === "string") sources.push({ source: `앞서 첨부한 「${clean(one.name).slice(0, 60) || "파일"}」`, text: one.text });
  }
  for (const { source, text } of sources) {
    const table = studentTableIn(typeof text === "string" ? text : "");
    if (!table) continue;
    const { who } = table;
    const columns = table.header
      .map((header, index) => ({ index, header }))
      .filter(({ index, header }) => index !== who.name && index !== who.id && header && !SKIP_HEADER_RE.test(header));
    if (!columns.length) continue;
    const students = table.rows
      .map((cells) => ({ name: who.name >= 0 ? cells[who.name] : "", id: who.id >= 0 ? cells[who.id] : "", cells }))
      .filter((one) => one.name || one.id);
    if (!students.length) continue;
    return { source, ...table, columns, students };
  }
  return null;
};

/** 줄 수와 사람 수. 한 학생이 여러 줄인 기록 표의 40줄을 「학생 40명」이라고 알려, 없는 15명을 찾으라는 답이 나갔다(#2948). */
const whoText = (students) => {
  const people = new Set(students.map((one) => one.id || one.name)).size;
  return people === students.length ? `학생 ${people}명` : `${students.length}줄, 서로 다른 학생 ${people}명(같은 학생이 여러 줄에 나옴, 줄 수는 학생 수가 아님)`;
};

/** 턴 앞 사실 한 줄. 학생 이름은 싣지 않는다(표 자체는 도구가 읽는다). */
export const pastedTableNote = (table, { evaluationTool = false } = {}) => {
  if (!table) return "";
  const shown = table.columns.slice(0, 12).map((one) => `「${one.header.slice(0, 40)}」`);
  const heads = `${shown.join(", ")}${table.columns.length > 12 ? ` 외 ${table.columns.length - 12}개` : ""}`;
  const bad = table.badRows ? ` 칸 수가 머리줄보다 많은 줄 ${table.badRows}개는 읽지 않았습니다.` : "";
  const use = evaluationTool
    ? " 이 표를 수업 평가 칸에 넣으라는 요청이면 save_course_evaluations에 entries 대신 fromTable: true와 수업 이름을 주세요. 코드가 표의 열을 같은 이름의 평가 항목에, 줄을 수강생에 맞춰 옮깁니다. 표의 값을 entries로 옮겨 적지 마세요."
    : "";
  return `${table.source}: ${whoText(table.students)}, 넣을 수 있는 열 ${heads}.${bad}${use}`;
};

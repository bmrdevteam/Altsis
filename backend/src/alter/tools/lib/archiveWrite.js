/**
 * 학생 기록(학교 기록 양식 Archive)에 넣을 값을 정한다(save_student_records의 계산 부분, DB 없이 시험한다).
 *
 * 2026-12-12 평가·학습 자료 영역 점검: Alter는 학생 기록을 읽을 수만 있었다(get_student_records).
 * 기록 초안(archive-draft)은 학생 기록 화면에서 항목을 연 채로만 만들어졌고, 그 카드도 화면에 칸을 채울 뿐
 * 저장하지 않았다. "김하늘 진로 희망에 '수의사' 넣어 줘", "우리 반 행동특성 초안 써서 저장해 줘"는 끝나지 않았다.
 * 어느 기록 항목·어느 학생·어느 칸에 어떤 값을 넣는지, 넣어도 되는지는 모델이 아니라 여기서 정한다.
 *  - 항목: 학교 기록 양식(formArchive) 중 내가 고칠 수 있는 것. 권한은 화면(archives.updateByRegistration)과 같다.
 *  - 칸: 글·숫자·선택 칸만. 파일 칸과 주소·연락처 같은 개인정보 칸은 Alter가 쓰지 않는다.
 *  - 학생: 이번 학기 이 학교 학생 중 이 항목을 고칠 수 있는 학생. 이름이 둘 이상 맞으면 고르지 않는다.
 *  - 한 줄 기록(object)은 칸 값을 바꾸고, 여러 줄 기록(array, 상담·봉사처럼 쌓이는 것)은 학생마다 한 줄을 덧붙인다.
 *  - 이미 쓴 칸은 덮어쓰라고 했을 때만 바꾼다.
 *  - 여러 줄 기록의 「고쳐 줘」는 있는 줄을 고친다(#1484): 줄 번호(row)를 받거나, 덮어쓰라는데 그 학생 줄이 하나뿐이면 그 줄.
 *    줄이 여럿인데 번호가 없으면 고르지 않고 되묻는다. 덧붙이기와 고치기는 카드·답에서 다른 말로 적는다.
 */

import crypto from "node:crypto";
import { archiveEditScope, isHomeroomOf } from "../../../services/archiveAuthority.js";
import { isPiiArchiveLabel } from "../../../services/alterSearchCatalog.js";
import { quoteWith } from "../../core/particle.js";
import { listParam, sayAs, sayJoin, sayParts } from "../../core/say.js";
import { pickTargetLabels } from "./evaluationDraftTarget.js";
import { isEmptyValue, matchField, matchStudent, normalizeValue } from "./evaluationWrite.js";

const WRITABLE_TYPES = new Set(["input", "input-number", "select"]);
const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
const idText = (value) => String(value?._id ?? value ?? "");
const asText = (value) => (value == null ? "" : typeof value === "string" ? value : String(value));

export const isArrayItem = (item) => String(item?.dataType || "array") === "array";

/** Alter가 쓰는 칸: 글·숫자·선택. 파일과 개인정보 라벨은 뺀다. */
export const writableArchiveFields = (item) =>
  (Array.isArray(item?.fields) ? item.fields : []).filter(
    (field) => field?.label && WRITABLE_TYPES.has(String(field.type || "input")) && !isPiiArchiveLabel(field.label)
  );

/**
 * 이 기록 항목을 내가 고칠 수 있는 범위: "all" 이 학교 학생 전부, "mine" 담임·부담임 학생, "self" 자기 기록, "" 없음.
 * 판정은 학생 기록 화면(archives.updateByRegistration)과 같은 services/archiveAuthority.js가 한다(#1149).
 */
export { archiveEditScope };

/** 그 학생 등록이 내 범위 안인지(mine이면 담임·부담임, self면 내 등록). */
export const inScope = (scope, studentReg, userId) => {
  if (scope === "all") return true;
  if (scope === "mine") return isHomeroomOf(studentReg, userId);
  return scope === "self" && Boolean(idText(userId)) && idText(studentReg?.user) === idText(userId);
};

/** 말한 기록 항목 이름 → 고칠 수 있는 항목 하나. */
export const matchArchiveItem = (items = [], said = "") => {
  const list = items.filter((item) => item?.label);
  const text = squash(said);
  if (!text) return list.length === 1 ? { item: list[0] } : { none: true };
  const exact = list.filter((item) => squash(item.label) === text);
  if (exact.length === 1) return { item: exact[0] };
  const picked = pickTargetLabels(
    list.map((item) => item.label),
    said
  );
  const hits = list.filter((item) => picked.includes(item.label) || squash(item.label).includes(text));
  if (hits.length === 1) return { item: hits[0] };
  return hits.length ? { ambiguous: hits } : { none: true };
};

/** 초안 행은 학생을 사용자 _id로 적는다. 그것부터 맞춰 보고, 아니면 등록 id·학생 아이디·이름으로. */
export const matchArchiveStudent = (rows = [], said = "") => {
  const text = String(said ?? "").trim();
  const byUser = rows.filter((row) => idText(row.user) === text);
  if (byUser.length === 1) return { row: byUser[0] };
  return matchStudent(rows, text);
};

/**
 * @param {{ item: object, rows: Array<{ _id, user, studentId, studentName, data }>, entries: Array<{ student: string, field: string, value: string }>, overwrite?: boolean, others?: Array<object>, selfOnly?: boolean }} args
 *   rows[].data: 그 학생 기록의 이 항목 값(object면 칸 값 객체, array면 줄 배열)
 *   others: 이 학교 학생이지만 내 범위 밖인 등록(이름이 거기 맞으면 "없는 학생"이 아니라 "범위 밖"), selfOnly: 자기 기록만 고칠 수 있음
 * @returns {{ changes: Array<{ registration: string, studentName: string, label: string, value: string, before: string }>, kept: Array<{ studentName: string, label: string }>, problems: string[], issues: Array<{ code: string, text: string }>, append: boolean }}
 *   issues[].code: 왜 못 넣는지(#1149). 칸 이름이 틀린 것과 권한이 없는 것을 같은 말로 하지 않는다.
 */
export const planArchiveSave = ({ item, rows = [], entries = [], overwrite = false, others = [], selfOnly = false }) => {
  const fields = writableArchiveFields(item);
  const allLabels = (Array.isArray(item?.fields) ? item.fields : []).map((field) => field?.label).filter(Boolean);
  const append = isArrayItem(item);
  const changes = [];
  const kept = [];
  const problems = [];
  const issues = [];
  const problem = (code, text) => {
    problems.push(text);
    issues.push({ code, text });
  };
  const seen = new Map();
  // 여러 줄 기록에서 한 학생 줄의 칸 하나라도 넣지 못하면 그 학생 줄은 덧붙이지 않는다(#1209). 빠진 칸이 빈 채로 한 줄이 쌓인다.
  const broken = new Set();
  const rowCount = (row) => (Array.isArray(row.data) ? row.data.length : 0);
  for (const entry of entries) {
    const who = matchArchiveStudent(rows, entry.student);
    if (who.ambiguous) {
      problem("AMBIGUOUS_STUDENT", `${entry.student}: 같은 이름의 학생이 ${who.ambiguous.length}명이라 학생 아이디로 골라야 합니다`);
      continue;
    }
    if (!who.row) {
      const outside = selfOnly || Boolean(matchArchiveStudent(others, entry.student).row || matchArchiveStudent(others, entry.student).ambiguous);
      if (outside) problem("STUDENT_OUT_OF_SCOPE", `${entry.student}: ${selfOnly ? "자기 기록만 고칠 수 있습니다" : "이 기록을 고칠 수 있는 내 범위 밖의 학생입니다"}`);
      else problem("NO_SUCH_STUDENT", `${entry.student}: 이번 학기 이 학교 학생 중 맞는 학생이 없습니다`);
      continue;
    }
    const which = matchField(fields, entry.field);
    if (!which.field && append) broken.add(idText(who.row));
    if (!which.field) {
      const blocked = allLabels.find((label) => squash(label) === squash(entry.field));
      if (which.ambiguous) problem("AMBIGUOUS_FIELD", `${entry.field}: 맞는 칸이 여럿입니다(${which.ambiguous.map((field) => field.label).join(", ")})`);
      else if (blocked) problem("FIELD_NOT_WRITABLE", `${blocked}: 파일·개인정보 칸이라 Alter가 쓰지 않습니다(권한 문제 아님, 화면에서 직접 입력)`);
      else problem("NO_SUCH_FIELD", `${entry.field}: 「${item?.label}」 기록에 없는 칸입니다. ${fields.length ? `이 기록에 있는 칸은 ${fields.map((field) => `「${field.label}」`).join(", ")}입니다` : "이 기록에는 Alter가 쓰는 칸이 없습니다"}`);
      continue;
    }
    const { field } = which;
    const checked = normalizeValue(field, entry.value);
    if (checked.bad) {
      if (append) broken.add(idText(who.row));
      problem("VALUE_INVALID", `${who.row.studentName} ${field.label}: ${checked.bad}`);
      continue;
    }
    // 여러 줄 기록에서 고칠 줄: 번호를 받았거나, 덮어쓰라는데 줄이 하나뿐인 학생.
    const count = append ? rowCount(who.row) : 0;
    // 줄이 하나라 번호 없이 「고쳐」를 그 줄로 읽는 것은, 같은 학생 칸에 줄 번호를 하나도 적지 않았을 때만(#2677: 「1번째 줄은 고치고 새 줄 더해」의 새 줄 칸이 1번째 줄로 갔다).
    const guessRow = overwrite && !entries.some((one) => one.row && one.student === entry.student);
    const rowNo = append ? Number(entry.row) || (guessRow && count === 1 ? 1 : 0) : 0;
    // 번호 없는 칸에 같은 칸이 두 번 오면 고칠 줄과 새 줄이 섞인 것이다(#2677). 짐작하지 않고 줄 번호를 받는다.
    const rowless = entries.filter((one) => !one.row && one.student === entry.student).map((one) => one.field);
    const repeats = append && !entry.row && guessRow && new Set(rowless).size < rowless.length;
    if (repeats) {
      if (!seen.has(`mixed|${idText(who.row)}`)) problem("MIXED_ROWS", `${who.row.studentName}: 「${item?.label}」에 같은 칸이 두 번 왔습니다. 있는 줄을 고치는 칸에는 줄 번호(row)를, 새 줄 칸에는 번호 없이 다시 부르세요`);
      seen.set(`mixed|${idText(who.row)}`, true);
      continue;
    }
    if (append && !entry.row && guessRow && count > 1) {
      problem("AMBIGUOUS_ROW", `${who.row.studentName}: 「${item?.label}」 줄이 ${count}개라 몇 번째 줄을 고칠지 정해야 합니다(get_student_records의 줄 번호를 row에)`);
      continue;
    }
    if (rowNo > count) {
      problem("NO_SUCH_ROW", `${who.row.studentName}: 「${item?.label}」 기록은 ${count}줄이라 ${rowNo}번째 줄이 없습니다`);
      continue;
    }
    const key = `${idText(who.row)}|${rowNo || "new"}|${field.label}`;
    if (seen.has(key)) {
      // 같은 칸에 다른 값이 또 오면 말없이 버리지 않는다(#2677: 새 줄의 「시간 1」이 사라짐).
      if (seen.get(key) !== checked.value) problem("DUPLICATE_FIELD", `${who.row.studentName} ${field.label}: 값이 둘(${seen.get(key)}, ${checked.value})입니다. 하나만 넣었습니다`);
      continue;
    }
    seen.set(key, checked.value);
    if (rowNo) {
      const line = who.row.data[rowNo - 1];
      const before = asText(line && typeof line === "object" ? line[field.label] : "");
      if (before.trim() === checked.value) continue;
      changes.push({ registration: idText(who.row), studentName: who.row.studentName, label: field.label, value: checked.value, before, row: rowNo });
      continue;
    }
    if (append) {
      // 여러 줄 기록은 새 줄을 덧붙인다. before는 지금 줄 수(누를 때 줄이 바뀌었는지 본다).
      changes.push({ registration: idText(who.row), studentName: who.row.studentName, label: field.label, value: checked.value, before: `#${count}` });
      continue;
    }
    const current = who.row.data && typeof who.row.data === "object" && !Array.isArray(who.row.data) ? who.row.data : {};
    const before = asText(current[field.label]);
    if (before.trim() === checked.value) continue;
    if (!overwrite && !isEmptyValue(before)) {
      kept.push({ studentName: who.row.studentName, label: field.label });
      continue;
    }
    changes.push({ registration: idText(who.row), studentName: who.row.studentName, label: field.label, value: checked.value, before });
  }
  if (broken.size) {
    const dropped = changes.filter((one) => broken.has(one.registration) && !one.row);
    for (const name of new Set(dropped.map((one) => one.studentName))) problem("ROW_INCOMPLETE", `${name}: 한 줄의 칸 중 넣지 못하는 값이 있어 이 학생 줄은 덧붙이지 않습니다(값을 정한 뒤 다시 요청)`);
    return { changes: changes.filter((one) => one.row || !broken.has(one.registration)), kept, problems, issues, append };
  }
  return { changes, kept, problems, issues, append };
};

/** 저장할 데이터: 한 줄 기록은 지금 값에 바꾼 칸만 얹고, 여러 줄 기록은 새 줄 하나를 덧붙이거나(row 없음) 그 줄 칸만 바꾼다. */
export const nextArchiveData = (item, current, values, row = 0) => {
  if (isArrayItem(item)) {
    const rowsNow = Array.isArray(current) ? current : [];
    if (row) return rowsNow.map((line, idx) => (idx === row - 1 ? { ...(line && typeof line === "object" ? line : {}), ...values } : line));
    const added = {};
    for (const field of Array.isArray(item?.fields) ? item.fields : []) {
      if (!field?.label || field.type === "file" || field.type === "file-image") continue;
      added[field.label] = values[field.label] ?? "";
    }
    return [...rowsNow, added];
  }
  const base = current && typeof current === "object" && !Array.isArray(current) ? current : {};
  return { ...base, ...values };
};

/** 카드를 만들 때 본 칸의 지금 값(여러 줄이면 줄 수). 누를 때 달라졌으면 저장하지 않는다. */
export const archivePinOf = (changes = []) =>
  crypto
    .createHash("sha1")
    .update(
      changes
        .map((one) => `${one.registration}|${one.row || ""}|${one.label}|${one.before}`)
        .sort()
        .join("\n")
    )
    .digest("hex")
    .slice(0, 16);

const names = (list, max = 5) => {
  const unique = [...new Set(list)];
  return `${unique.slice(0, max).join(", ")}${unique.length > max ? ` 외 ${unique.length - max}명` : ""}`;
};

/** 여러 줄 기록에서 고치는 줄 이름(#1484): "사랑01 1번째 줄". */
const namesParam = (list, max = 5) => listParam([...new Set(list)].slice(0, max), new Set(list).size);
const rowText = (one) => `${one.studentName} ${one.row}번째 줄`;

/** 확인 카드 글(300자 안). 어느 기록 어느 칸에 누구에게, 덮어쓰는지·덧붙이는지·있는 줄을 고치는지, 학생에게 보이는지. */
export const archiveSaveSummary = ({ item, changes, kept = [], append = false }) => {
  const added = changes.filter((one) => !one.row);
  const edits = changes.filter((one) => one.row);
  const labels = [...new Set(changes.map((one) => one.label))];
  const students = new Set(added.map((one) => one.registration)).size;
  // 여러 줄 기록은 한 학생의 여러 칸이 한 줄이라 학생 이름만 보인다.
  const short = !append && changes.every((one) => one.value.length <= 12);
  const who = short
    ? changes.slice(0, 8).map((one) => `${one.studentName} ${one.value}`).join(", ") + (changes.length > 8 ? ` 외 ${changes.length - 8}건` : "")
    : names(added.map((one) => one.studentName));
  const replaced = changes.filter((one) => !append && !isEmptyValue(one.before)).length;
  const seen = item?.authStudent === "view" || item?.authStudent === "viewAndEdit";
  const title = `「${item?.label}」`;
  // 글자는 전과 같다. 문장마다 종류와 값을 붙여 잇는다(이름 목록 값은 「가, 나 +2」 꼴 — 낱말이 섞이지 않게).
  const label = String(item?.label || "");
  const whoParam = short ? listParam(changes.slice(0, 8).map((one) => `${one.studentName} ${one.value}`), changes.length) : namesParam(added.map((one) => one.studentName));
  const editLine = edits.length ? sayAs(`학생 기록 ${title}의 있는 줄을 고침(새 줄 아님): ${names(edits.map(rowText))}.`, "say.summary.recordRowsEdit", { item: label, rows: namesParam(edits.map((one) => `${one.studentName} #${one.row}`)) }).text : "";
  const parts = [
    append
      ? added.length
        ? sayAs(`학생 기록 ${title}에 ${students}명 한 줄씩 덧붙임(${labels.join("·")}): ${who}.`, "say.summary.recordAppend", { item: label, n: students, labels: labels.join(", "), who: whoParam }).text
        : ""
      : sayAs(`학생 기록 ${title} ${labels.join("·")} 칸에 ${students}명 저장: ${who}.`, "say.summary.recordSave", { item: label, n: students, labels: labels.join(", "), who: whoParam }).text,
    editLine,
    replaced ? sayAs(`이미 쓴 칸 ${replaced}개를 바꿉니다.`, "say.note.evalReplaced", { n: replaced }).text : "",
    kept.length ? sayAs(`이미 쓴 칸 ${kept.length}개는 그대로 둡니다.`, "say.note.evalKept", { n: kept.length }).text : "",
    seen ? sayAs(`${quoteWith(label, "은/는")} 학생도 보는 기록입니다.`, "say.note.recordStudentSees", { item: label }).text : "",
  ];
  const text = sayJoin(parts.filter(Boolean), " ");
  return text.length > 300 ? text.slice(0, 300) : text;
};

const CARD_ROWS = 12;

/**
 * 확인 카드의 표(#1209): 학생마다 한 줄, 넣을 칸과 값. 여러 칸 기록도 누르기 전에 값을 본다.
 * 한 줄 기록에서 이미 쓴 칸을 바꾸면 전 값도 보인다. 칸 이름과 값은 학교 기록 양식 그대로.
 */
export const archiveSaveCard = ({ changes = [], append = false }) => {
  const byStudent = new Map();
  for (const one of changes) {
    // 여러 줄 기록에서 있는 줄을 고치면 그 줄이 카드 한 줄이다(#1484). 전 값도 보인다.
    const key = `${one.registration}|${one.row || ""}`;
    if (!byStudent.has(key)) byStudent.set(key, { name: one.row ? rowText(one) : one.studentName, list: [], ...(one.row ? { i18n: { label: { key: "say.label.studentRow", params: { name: one.studentName, n: one.row } } } } : {}) });
    byStudent.get(key).list.push(one);
  }
  const single = new Set(changes.map((one) => one.label)).size === 1;
  const text = (list, key) => list.map((one) => (single ? one[key] : `${one.label} ${one[key] || "(빈칸)"}`)).join(" · ");
  const students = [...byStudent.values()];
  const fields = students.slice(0, CARD_ROWS).map(({ name, list, i18n }) => {
    const replaced = list.some((one) => (one.row || !append) && !isEmptyValue(one.before));
    return { label: name, value: text(list, "value"), ...(replaced ? { before: text(list, "before") } : {}), ...(i18n ? { i18n } : {}) };
  });
  const more = students.length > CARD_ROWS ? `외 ${students.length - CARD_ROWS}명은 카드 글에 이름만 보입니다.` : "";
  const added = changes.some((one) => !one.row);
  const edited = changes.some((one) => one.row);
  const how = append ? [added ? "학생마다 새 줄 하나" : "", edited ? "번호 적힌 줄은 있는 줄을 고침" : ""].filter(Boolean).join(", ") : "";
  const note = sayParts([how, more].filter(Boolean).join(". "), [append && added && ["say.note.recordNewRow"], append && edited && ["say.note.recordRowEdited"], more && ["say.note.moreStudentsNamed", { n: students.length - CARD_ROWS }]]);
  return { fields, ...(note ? { note } : {}) };
};

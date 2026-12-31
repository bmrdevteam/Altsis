/**
 * 교사가 열람 권한이 있는 학생 기록(학교 기록 양식 Archive).
 * - 학생: 이번 학기·이 학교에 등록된 학생 중 이름이 맞는 한 명. 여러 명이면 이름·학년·반만 돌려주고 고르게 한다.
 * - 항목: 학교 기록 양식(formArchive) 중 canReadArchiveItem이 허락하는 것만. 화면(archives.findByRegistration)과 같은 규칙이다.
 *   - 관리자 열람 항목은 학교 관리자, 전체 학생 항목은 교사, 내 학생 항목은 그 학생의 담임·부담임.
 * - 필드: 개인정보 라벨(주소·연락처 등)과 파일 필드는 뺀다.
 * 결과는 도구 결과 상한 안에 들도록 여기서 줄이고, 줄였으면 알린다.
 */

import { Archive, Registration, School, Season } from "../../../models/index.js";
import { canReadArchiveItem, isPiiArchiveLabel } from "../../../services/alterSearchCatalog.js";
import { isKeptFromAi } from "../../../utils/archiveKeptFromAi.js";
import { MAX_TOOL_RESULT_CHARS } from "../../core/limits.js";
import { nameFilterFact, nameHas } from "../../core/nameFilter.js";
import { clip, compact } from "./compact.js";

const MATCH_LIMIT = 8;
const ENTRY_LIMIT = 10;
const FIELD_LIMIT = 15;
const CELL_CHARS = 150;
const BUDGET = MAX_TOOL_RESULT_CHARS - 1500;
const FILE_TYPES = new Set(["file", "file-image"]);

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 객체·배열 값 안의 개인정보 키(주소·연락처 등)를 뺀다. */
const dropPiiKeys = (value, depth = 0) => {
  if (depth > 4 || value == null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((entry) => dropPiiKeys(entry, depth + 1));
  const out = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!isPiiArchiveLabel(key)) out[key] = dropPiiKeys(entry, depth + 1);
  }
  return out;
};

const cell = (value) => {
  if (value == null) return undefined;
  if (typeof value === "string") return clip(value, CELL_CHARS);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return clip(JSON.stringify(dropPiiKeys(value)), CELL_CHARS);
  } catch {
    return undefined;
  }
};

/** 보여 줄 필드: 개인정보 라벨과 파일은 뺀다. */
export const visibleArchiveFields = (item) =>
  (Array.isArray(item?.fields) ? item.fields : [])
    .filter((field) => field?.label && !isPiiArchiveLabel(field.label) && !FILE_TYPES.has(field.type))
    .map((field) => String(field.label));

const projectEntry = (fields, entry) => {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return {};
  const out = {};
  for (const name of fields.slice(0, FIELD_LIMIT)) {
    const text = cell(entry[name]);
    if (!text) continue;
    // 앞부분이 같은 긴 이름이 겹치면 원래 이름을 쓴다.
    const key = clip(name, 40);
    out[key in out ? name : key] = text;
  }
  return out;
};

/** 기록 항목 하나를 줄인 모양. 배열 기록은 최근 항목부터 ENTRY_LIMIT개. */
export const projectArchiveItem = (item, raw) => {
  const fields = visibleArchiveFields(item);
  const moreFields = Math.max(0, fields.length - FIELD_LIMIT);
  if (item.dataType === "array") {
    const list = Array.isArray(raw) ? raw : [];
    const start = Math.max(0, list.length - ENTRY_LIMIT);
    // 줄 번호(1부터, 저장 순서)를 붙인다: 지우기(remove_student_records rows)가 이 번호로 줄을 고른다(#1252).
    const recent = list.slice(start).map((entry, index) => ({ no: start + index + 1, entry })).reverse();
    return compact({
      label: clip(item.label, 40),
      total: list.length,
      entries: recent.map(({ no, entry }) => ({ 줄: no, ...projectEntry(fields, entry) })).filter((row) => Object.keys(row).length > 1),
      moreEntries: list.length > recent.length ? list.length - recent.length : undefined,
      moreFields: moreFields || undefined,
    });
  }
  return compact({
    label: clip(item.label, 40),
    values: projectEntry(fields, raw),
    moreFields: moreFields || undefined,
  });
};

const fitItems = (items, budget) => {
  const kept = [];
  let used = 2;
  for (const item of items) {
    let row = item;
    let size = JSON.stringify(row).length + 1;
    // 항목 하나가 너무 크면 오래된 항목부터 덜어 낸다.
    while (size + used > budget && Array.isArray(row.entries) && row.entries.length > 1) {
      row = { ...row, entries: row.entries.slice(0, -1), moreEntries: (row.moreEntries || 0) + 1 };
      size = JSON.stringify(row).length + 1;
    }
    if (used + size > budget) break;
    kept.push(row);
    used += size;
  }
  return kept;
};

const sameName = (a, b) => String(a || "").trim() === String(b || "").trim();

/**
 * @param {{ academyId: string, schoolId: object, seasonId: string, user: object, registration?: object, student: string, item?: string }} input
 */
export const loadStudentRecords = async ({
  academyId,
  schoolId,
  seasonId,
  user,
  registration,
  student,
  grade = "",
  group = "",
  item = "",
}) => {
  const studentQuery = String(student || "").trim().slice(0, 30);
  const gradeQuery = String(grade || "").trim().slice(0, 20);
  const groupQuery = String(group || "").trim().slice(0, 20);
  const itemQuery = String(item || "").trim().slice(0, 40);
  if (!studentQuery) return { matches: [], studentQuery };
  // 학기와 학교가 서로 맞는지 다시 본다. 다른 학교 학기로 넓혀 읽지 않게.
  const season = await Season(academyId).findById(seasonId).select("school").lean();
  if (!season || String(season.school) !== String(schoolId)) return { matches: [], studentQuery };

  const scope = { season: seasonId, school: schoolId, role: "student" };
  if (gradeQuery) scope.grade = gradeQuery;
  if (groupQuery) scope.group = groupQuery;
  const fields = "user userId userName grade group teacher subTeacher";
  // 이름이 정확히 같은 학생을 먼저 찾는다. 이름 일부로 찾으면 정렬 창 밖으로 밀릴 수 있다.
  const exact = await Registration(academyId)
    .find({ ...scope, userName: studentQuery })
    .select(fields)
    .sort({ grade: 1, group: 1, _id: 1 })
    .limit(MATCH_LIMIT + 1)
    .lean();
  const matches = exact.length
    ? exact
    : await Registration(academyId)
        .find({ ...scope, userName: { $regex: escapeRegex(studentQuery), $options: "i" } })
        .select(fields)
        .sort({ userName: 1, _id: 1 })
        .limit(MATCH_LIMIT + 1)
        .lean();
  if (matches.length !== 1) {
    return {
      matches: matches.slice(0, MATCH_LIMIT).map((row) => compact({ name: row.userName, grade: row.grade, group: row.group })),
      moreMatches: matches.length > MATCH_LIMIT,
      studentQuery,
    };
  }

  const studentReg = matches[0];
  const school = await School(academyId).findById(schoolId).select("formArchive").lean();
  const schoolRef = { _id: schoolId };
  // 항목 이름 자체가 개인정보(예: 보호자 연락처)면 항목째 뺀다.
  const all = (Array.isArray(school?.formArchive) ? school.formArchive : []).filter(
    (row) => row?.label && !isPiiArchiveLabel(row.label)
  );
  const named = itemQuery ? all.filter((row) => nameHas(row.label, itemQuery)) : all;
  const kept = named.filter(isKeptFromAi);
  const readable = named.filter((row) => canReadArchiveItem(row, user, registration, studentReg, schoolRef));
  const base = {
    student: compact({ name: studentReg.userName, grade: studentReg.grade, group: studentReg.group }),
    studentQuery,
    itemQuery,
    namedItems: named.length,
    hiddenItems: named.length - readable.length - kept.length,
    ...(kept.length ? { keptLabels: kept.map((row) => row.label).slice(0, 10) } : {}),
    // 권한이 없어 뺀 항목 이름(#1149). 이름은 양식 칸 이름이라 학생 정보가 아니다. 없으면 "볼 내용 없음"이
    // 빈 기록인지 권한 문제인지 가릴 수 없어 첫 답이 흐렸다.
    ...(named.length > readable.length + kept.length
      ? { hiddenLabels: named.filter((row) => !readable.includes(row) && !kept.includes(row)).map((row) => row.label).slice(0, 10) }
      : {}),
    // 이름 조건에 맞는 항목이 없을 때 볼 수 있는 항목 이름 전체(#1180). 다른 항목을 맞는 것처럼 그리지 않게 결과 문장이 쓴다.
    ...(itemQuery && !named.length
      ? { readableLabels: all.filter((row) => canReadArchiveItem(row, user, registration, studentReg, schoolRef)).map((row) => row.label) }
      : {}),
  };
  if (!readable.length) return { ...base, items: [] };

  const archive = await Archive(academyId).findOne({ school: schoolId, user: studentReg.user });
  const data = archive?.data && typeof archive.data === "object" ? archive.data : {};
  const projected = readable.map((row) => projectArchiveItem(row, data[row.label]));
  const fitted = fitItems(projected, BUDGET - JSON.stringify(base).length);
  // 오래된 항목을 덜어 냈거나(moreEntries) 항목이 빠졌으면 일부만이다.
  const cut = fitted.length < projected.length || fitted.some((row) => row.moreEntries || row.moreFields);
  return { ...base, items: fitted, readableItems: readable.length, partial: cut };
};

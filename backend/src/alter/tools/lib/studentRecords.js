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
import { MAX_TOOL_RESULT_CHARS } from "../../core/limits.js";
import { clip, compact } from "./compact.js";

const MATCH_LIMIT = 8;
const ENTRY_LIMIT = 10;
const FIELD_LIMIT = 15;
const CELL_CHARS = 150;
const BUDGET = MAX_TOOL_RESULT_CHARS - 1500;
const FILE_TYPES = new Set(["file", "file-image"]);

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const cell = (value) => {
  if (value == null) return undefined;
  if (typeof value === "string") return clip(value, CELL_CHARS);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return clip(JSON.stringify(value), CELL_CHARS);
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
    if (text) out[clip(name, 30)] = text;
  }
  return out;
};

/** 기록 항목 하나를 줄인 모양. 배열 기록은 최근 항목부터 ENTRY_LIMIT개. */
export const projectArchiveItem = (item, raw) => {
  const fields = visibleArchiveFields(item);
  const moreFields = Math.max(0, fields.length - FIELD_LIMIT);
  if (item.dataType === "array") {
    const list = Array.isArray(raw) ? raw : [];
    const recent = list.slice(-ENTRY_LIMIT).reverse();
    return compact({
      label: clip(item.label, 40),
      total: list.length,
      entries: recent.map((entry) => projectEntry(fields, entry)).filter((row) => Object.keys(row).length),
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
export const loadStudentRecords = async ({ academyId, schoolId, seasonId, user, registration, student, item = "" }) => {
  const studentQuery = String(student || "").trim().slice(0, 30);
  const itemQuery = String(item || "").trim().slice(0, 40);
  if (!studentQuery) return { matches: [], studentQuery };
  // 학기와 학교가 서로 맞는지 다시 본다. 다른 학교 학기로 넓혀 읽지 않게.
  const season = await Season(academyId).findById(seasonId).select("school").lean();
  if (!season || String(season.school) !== String(schoolId)) return { matches: [], studentQuery };

  const found = await Registration(academyId)
    .find({
      season: seasonId,
      school: schoolId,
      role: "student",
      userName: { $regex: escapeRegex(studentQuery), $options: "i" },
    })
    .select("user userId userName grade group teacher subTeacher teacherName subTeacherName")
    .sort({ userName: 1, _id: 1 })
    .limit(MATCH_LIMIT + 1)
    .lean();
  const exact = found.filter((row) => sameName(row.userName, studentQuery));
  const matches = exact.length ? exact : found;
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
  const all = (Array.isArray(school?.formArchive) ? school.formArchive : []).filter((row) => row?.label);
  const named = itemQuery ? all.filter((row) => String(row.label).includes(itemQuery)) : all;
  const readable = named.filter((row) => canReadArchiveItem(row, user, registration, studentReg, schoolRef));
  const base = {
    student: compact({ name: studentReg.userName, grade: studentReg.grade, group: studentReg.group }),
    studentQuery,
    itemQuery,
    namedItems: named.length,
    hiddenItems: named.length - readable.length,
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

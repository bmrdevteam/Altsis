/**
 * 결재 보기 목록: 서버에서 상태 계산·검색·필터·집계·정렬·쪽 나누기.
 * 프론트 sheetApprovalList.ts / sheetRowFilter.ts 와 같은 규칙을 따른다.
 */
import { isCurrentApprover, normalizeApprovalValue } from "./approvalLine.js";
import { DEFAULT_TIME_ZONE, dayKey } from "./schoolTime.js";

export const APPROVAL_INBOX_FILTERS = [
  "mine",
  "pending",
  "approved",
  "rejected",
  "mineSubmitted",
  "all",
];
export const APPROVAL_LIST_SORTS = ["submittedDesc", "waitingDesc", "stepAsc"];
export const APPROVAL_LIST_DEFAULT_LIMIT = 50;
export const APPROVAL_LIST_MAX_LIMIT = 200;

export const RESPONDENT_FILTER_KEY = "_respondentName";
export const SUBMITTED_AT_FILTER_KEY = "_submittedAt";

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const TITLE_FIELD_TYPES = new Set(["text", "textarea", "select"]);
// toLocale*String은 부를 때마다 형식기를 새로 만들어 행마다 부르면 느리다. 같은 옵션의 형식기를 한 번만 만든다.
const DAY = { year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" };
const KO_DATE = new Intl.DateTimeFormat("ko-KR", { ...DAY, timeZone: "UTC" });
const submittedFormats = new Map(); // 학교 시간대 → 제출일 형식기

const idOf = (field) => String(field?._id ?? "");

/* ───────────── 목록에 필요한 data 칸 ───────────── */

/** 목록 한 줄을 그리는 데 필요한 칸: 결재 칸, 제목 후보 칸, 파일 칸 */
export function approvalListDataFieldIds(fields = []) {
  const ids = new Set();
  const candidates = fields.filter(
    (f) => f.type !== "approval" && f.type !== "circulation" && f.type !== "content"
  );
  for (const f of fields) {
    if (f.type === "approval" || f.type === "file") ids.add(idOf(f));
  }
  const titled = candidates.find((f) => (f.label || "").trim() === "제목");
  if (titled) ids.add(idOf(titled));
  const firstText = candidates.find((f) => TITLE_FIELD_TYPES.has(f.type));
  if (firstText) ids.add(idOf(firstText));
  return [...ids].filter(Boolean);
}

export function pickRowData(data, fieldIds) {
  const source = data instanceof Map ? Object.fromEntries(data.entries()) : data || {};
  const out = {};
  for (const id of fieldIds) {
    if (source[id] !== undefined) out[id] = source[id];
  }
  return out;
}

/* ───────────── 결재 상태 ───────────── */

function pickApprovalField(approvalFields, data, userId) {
  if (approvalFields.length === 0) return null;
  if (userId) {
    const mine = approvalFields.find((f) =>
      isCurrentApprover(data?.[idOf(f)], userId, f)
    );
    if (mine) return mine;
  }
  return approvalFields[0];
}

const toIso = (value) => {
  if (!value) return undefined;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
};

/**
 * @returns {null | { row, status, isMyTurn, isMineSubmitted, currentStep, waitingSince, submittedAt }}
 */
export function buildApprovalListEntry(row, approvalFields, { userId, userOid } = {}) {
  const field = pickApprovalField(approvalFields, row.data, userId);
  if (!field) return null;
  const raw = row.data?.[idOf(field)];
  const approval = normalizeApprovalValue(raw, field);
  const submittedAt = toIso(row._submittedAt);
  let waitingSince = submittedAt;
  const idx = approval?.currentStep ?? 0;
  if (approval && idx > 0) {
    const prevActedAt = toIso(approval.steps?.[idx - 1]?.actedAt);
    if (prevActedAt) waitingSince = prevActedAt;
  }
  return {
    row,
    status: approval?.overallStatus || "",
    isMyTurn: isCurrentApprover(raw, userId, field),
    isMineSubmitted:
      (!!userOid && String(row._respondent) === String(userOid)) ||
      (!!userId && row._respondentId === userId),
    currentStep: typeof approval?.currentStep === "number" ? approval.currentStep : 0,
    waitingSince,
    submittedAt,
  };
}

export function matchesApprovalInbox(entry, filter) {
  if (filter === "mine") return entry.isMyTurn;
  if (filter === "pending") return entry.status === "pending";
  if (filter === "approved") return entry.status === "approved";
  if (filter === "rejected") return entry.status === "rejected";
  if (filter === "mineSubmitted") return entry.isMineSubmitted;
  return true;
}

export function countApprovalInbox(entries) {
  const counts = { mine: 0, pending: 0, approved: 0, rejected: 0, mineSubmitted: 0, all: 0 };
  for (const e of entries) {
    counts.all += 1;
    if (e.isMyTurn) counts.mine += 1;
    if (e.status === "pending") counts.pending += 1;
    if (e.status === "approved") counts.approved += 1;
    if (e.status === "rejected") counts.rejected += 1;
    if (e.isMineSubmitted) counts.mineSubmitted += 1;
  }
  return counts;
}

const timeOr = (iso, fallback) => (iso ? new Date(iso).getTime() : fallback);

export function sortApprovalEntries(entries, sort) {
  const copy = [...entries];
  if (sort === "waitingDesc") {
    copy.sort((a, b) => timeOr(a.waitingSince, Infinity) - timeOr(b.waitingSince, Infinity));
  } else if (sort === "stepAsc") {
    copy.sort((a, b) => a.currentStep - b.currentStep);
  } else {
    copy.sort((a, b) => timeOr(b.submittedAt, 0) - timeOr(a.submittedAt, 0));
  }
  return copy;
}

/* ───────────── 검색·항목 필터 ───────────── */

const STATUS_KO = { pending: "대기", approved: "승인", rejected: "반려" };

function personLabel(v) {
  if (!v || typeof v !== "object") return "";
  const name = typeof v.userName === "string" ? v.userName.trim() : "";
  const id = typeof v.userId === "string" ? v.userId.trim() : "";
  if (name && id) return `${name} (${id}) ${name}(${id})`;
  return name || id;
}

function readable(value) {
  if (value == null || value === "") return "";
  if (["string", "number", "boolean"].includes(typeof value)) return String(value);
  if (Array.isArray(value)) return value.map(readable).filter(Boolean).join(", ");
  if (typeof value === "object") {
    const person = personLabel(value);
    if (person) return person;
    if (typeof value.value === "string" && value.value.trim()) return value.value.trim();
    if (typeof value.label === "string" && value.label.trim()) return value.label.trim();
  }
  return "";
}

function koDate(ymd) {
  if (typeof ymd !== "string" || !YMD.test(ymd)) return "";
  const d = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return KO_DATE.format(d);
}

/** 셀 값을 검색용 글자로. 화면 표시(formatCellValue)를 포함하도록 넉넉하게 만든다. */
export function cellSearchText(value, field) {
  if (value == null) return "";
  const type = field?.type;
  if (type === "approval" && typeof value === "object") {
    const overall = value.overallStatus || value.status || "";
    if (value.version === 2 && Array.isArray(value.steps)) {
      const parts = value.steps.map(
        (s) =>
          `${s.label}:${STATUS_KO[s.status] || s.status || ""}${
            s.approver?.userName ? `(${s.approver.userName})` : ""
          }`
      );
      return `${STATUS_KO[overall] || overall} | ${parts.join(" → ")}`;
    }
    return `${STATUS_KO[overall] || overall} (${value.approver?.userName || ""})`;
  }
  if (type === "userSelect" && typeof value === "object" && !Array.isArray(value)) {
    return value.userName ? `${value.userName}(${value.userId || ""})` : "";
  }
  if (type === "circulation" && Array.isArray(value)) {
    return value
      .map((u) => (u?.userName ? `${u.userName}(${u.userId || ""})` : u?.userId || ""))
      .filter(Boolean)
      .join(", ");
  }
  if (type === "date" && typeof value === "string") {
    return `${value} ${koDate(value)}`;
  }
  if (type === "multiDate" && Array.isArray(value)) {
    return value.map((v) => `${v} ${koDate(v)}`).join(", ");
  }
  if (type === "link" && typeof value === "object" && value?.url) {
    return [value.title, value.ogTitle, value.url].filter(Boolean).join(" ");
  }
  if (type === "file" && Array.isArray(value)) {
    return value
      .map((f) =>
        f && typeof f === "object"
          ? [f.originalName, f.key, f.title, f.ogTitle, f.url].filter(Boolean).join(" ")
          : ""
      )
      .filter(Boolean)
      .join(", ");
  }
  if (type === "rating") return value ? "★".repeat(Number(value) || 0) : "";
  if (typeof value === "boolean") return value ? "Y" : "N";
  return readable(value);
}

function zonedYmd(value, zone) {
  if (!value) return null;
  if (typeof value === "string" && YMD.test(value)) return value;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    const prefix = String(value).slice(0, 10);
    return YMD.test(prefix) ? prefix : null;
  }
  return dayKey(d, zone);
}

function submittedLabel(value, zone) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  if (!submittedFormats.has(zone)) submittedFormats.set(zone, new Intl.DateTimeFormat("ko-KR", { ...DAY, hour: "2-digit", minute: "2-digit", timeZone: zone }));
  return submittedFormats.get(zone).format(d);
}

/** 상단 키워드 검색: 응답자·제출일(학교 시간대 zone의 날짜·시각)·보이는 칸 */
export function rowMatchesKeyword(row, keyword, fields, zone = DEFAULT_TIME_ZONE) {
  const kw = (keyword || "").trim().toLowerCase();
  if (!kw) return true;
  if ((row._respondentName || "").toLowerCase().includes(kw)) return true;
  if ((row._respondentId || "").toLowerCase().includes(kw)) return true;
  if (row._submittedAt) {
    if ((toIso(row._submittedAt) || "").toLowerCase().includes(kw)) return true;
    if (submittedLabel(row._submittedAt, zone).toLowerCase().includes(kw)) return true;
  }
  for (const field of fields) {
    const value = row.data?.[idOf(field)];
    if (value == null) continue;
    if (cellSearchText(value, field).toLowerCase().includes(kw)) return true;
  }
  return false;
}

const ymdInRange = (ymd, range) => {
  if (range.from && ymd < range.from) return false;
  if (range.to && ymd > range.to) return false;
  return true;
};

function cellYmdList(value, type, zone) {
  if (value == null || value === "") return [];
  if (type === "multiDate" && Array.isArray(value)) {
    return value.filter((v) => typeof v === "string" && YMD.test(v));
  }
  if (typeof value === "string") {
    const ymd = zonedYmd(value, zone);
    return ymd ? [ymd] : [];
  }
  return [];
}

/** 항목별 텍스트·날짜 필터 (AND). 순간은 학교 시간대(zone)의 날짜로 견준다. */
export function rowMatchesFieldFilters(row, textFilters = {}, dateFilters = {}, fields = [], zone = DEFAULT_TIME_ZONE) {
  for (const [key, raw] of Object.entries(textFilters || {})) {
    const q = String(raw || "").trim().toLowerCase();
    if (!q) continue;
    if (key === RESPONDENT_FILTER_KEY) {
      const hit =
        (row._respondentName || "").toLowerCase().includes(q) ||
        (row._respondentId || "").toLowerCase().includes(q);
      if (!hit) return false;
      continue;
    }
    const field = fields.find((f) => idOf(f) === key);
    if (!cellSearchText(row.data?.[key], field).toLowerCase().includes(q)) return false;
  }
  for (const [key, range] of Object.entries(dateFilters || {})) {
    if (!range || (!range.from && !range.to)) continue;
    let dates;
    if (key === SUBMITTED_AT_FILTER_KEY) {
      const ymd = zonedYmd(row._submittedAt, zone);
      dates = ymd ? [ymd] : [];
    } else {
      const field = fields.find((f) => idOf(f) === key);
      dates = cellYmdList(row.data?.[key], field?.type, zone);
    }
    if (!dates.some((ymd) => ymdInRange(ymd, range))) return false;
  }
  return true;
}

export function hasFieldFilters(textFilters = {}, dateFilters = {}) {
  return (
    Object.values(textFilters || {}).some((v) => !!String(v || "").trim()) ||
    Object.values(dateFilters || {}).some((r) => !!(r?.from || r?.to))
  );
}

/* ───────────── 요청 파싱 ───────────── */

const parseJsonObject = (raw) => {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    const parsed = JSON.parse(String(raw));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

export function parseApprovalListQuery(query = {}) {
  const inbox = APPROVAL_INBOX_FILTERS.includes(query.inbox) ? query.inbox : "all";
  const sort = APPROVAL_LIST_SORTS.includes(query.sort) ? query.sort : "submittedDesc";
  const skip = Math.max(0, parseInt(query.skip, 10) || 0);
  const rawLimit = parseInt(query.limit, 10);
  const limit = Math.min(
    APPROVAL_LIST_MAX_LIMIT,
    Math.max(1, Number.isFinite(rawLimit) ? rawLimit : APPROVAL_LIST_DEFAULT_LIMIT)
  );
  const textFilters = {};
  for (const [k, v] of Object.entries(parseJsonObject(query.textFilters))) {
    if (typeof v === "string") textFilters[k] = v.slice(0, 200);
  }
  const dateFilters = {};
  for (const [k, v] of Object.entries(parseJsonObject(query.dateFilters))) {
    if (!v || typeof v !== "object") continue;
    const from = typeof v.from === "string" && YMD.test(v.from) ? v.from : "";
    const to = typeof v.to === "string" && YMD.test(v.to) ? v.to : "";
    if (from || to) dateFilters[k] = { from, to };
  }
  const q = typeof query.q === "string" ? query.q.slice(0, 200) : "";
  return { inbox, sort, skip, limit, q, textFilters, dateFilters };
}

/**
 * 결재 목록 한 쪽을 만든다.
 * @param {object[]} rows - 보는 사람 기준으로 data가 걸러진 행 (최신순)
 * @param {object[]} fields - 양식 칸
 * @param {object} opts - parseApprovalListQuery 결과 + userId/userOid + zone(학교 시간대, 없으면 서울)
 */
export function buildApprovalListPage(rows, fields, opts) {
  const { inbox, sort, skip, limit, q, textFilters, dateFilters, userId, userOid, longTextHits, zone } = opts;
  const searchFields = fields.filter((f) => f.type !== "content");
  // 긴 글 칸은 DB에서 찾은 행 id(longTextHits)로 맞춘다 (approvalListSearch.js)
  const hitFields = longTextHits?.fields || {};
  const shortTextFilters = Object.fromEntries(Object.entries(textFilters || {}).filter(([k]) => !hitFields[k]));
  const inHits = (row) => Object.values(hitFields).every((ids) => ids.has(String(row._id)));
  const keywordHit = (row) => !!longTextHits?.keyword?.has(String(row._id));
  const approvalFields = fields.filter((f) => f.type === "approval");

  // 계정 없이 낸 응답(_guest)은 응답 하나가 한 사람이다
  const uniqueRespondents = (list) =>
    new Set(list.map((r) => (r._respondent ? String(r._respondent) : r._guest && `guest:${r._guest.no}`)).filter(Boolean)).size;

  const totalRowCount = rows.length;
  const totalRespondentCount = uniqueRespondents(rows);

  const filtered =
    q || hasFieldFilters(textFilters, dateFilters)
      ? rows.filter(
          (row) =>
            (rowMatchesKeyword(row, q, searchFields, zone) || keywordHit(row)) &&
            rowMatchesFieldFilters(row, shortTextFilters, dateFilters, searchFields, zone) &&
            inHits(row)
        )
      : rows;

  const entries = filtered
    .map((row) => buildApprovalListEntry(row, approvalFields, { userId, userOid }))
    .filter(Boolean);
  const counts = countApprovalInbox(entries);
  const inInbox = sortApprovalEntries(
    entries.filter((e) => matchesApprovalInbox(e, inbox)),
    sort
  );
  const listFieldIds = approvalListDataFieldIds(fields);
  const pageRows = inInbox.slice(skip, skip + limit).map((e) => ({
    ...e.row,
    data: pickRowData(e.row.data, listFieldIds),
  }));

  return {
    rows: pageRows,
    total: inInbox.length,
    counts,
    stats: {
      rowCount: filtered.length,
      respondentCount: uniqueRespondents(filtered),
      totalRowCount,
      totalRespondentCount,
    },
  };
}

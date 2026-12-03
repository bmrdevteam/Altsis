/**
 * 웹앱 권한 템플릿과 값 검증. DB에 의존하지 않는다.
 */

export const SDK_VERSION = "1";
export const POLICY_TEMPLATES = ["submission", "shared", "dashboard"];
export const FIELD_TYPES = ["string", "number", "boolean", "date", "file", "relation"];
export const COLLECTION_NAME_RE = /^[a-z][a-z0-9_]{0,40}$/;
export const FIELD_KEY_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,40}$/;

export const LIMITS = {
  htmlBytes: 2 * 1024 * 1024,
  collections: 5,
  fields: 30,
  recordBytes: 32 * 1024,
  pageSize: 100,
  maxSkip: 2000,
  filters: 8,
  recordsPerApp: 5000,
  fileBytes: 8 * 1024 * 1024,
  assetsPerApp: 200,
  appBytes: 80 * 1024 * 1024,
  zipBytes: 20 * 1024 * 1024,
  zipFiles: 20,
  /** zip 안 파일 압축 해제 합계 상한 (zip bomb 방지) */
  zipUncompressedBytes: 40 * 1024 * 1024,
};

const RULES = {
  submission: {
    staff: { select: "all", insert: true, update: "all", delete: true },
    member: { select: "own", insert: true, update: "own", delete: false },
    anon: { select: false, insert: false, update: false, delete: false },
  },
  shared: {
    staff: { select: "all", insert: true, update: "all", delete: true },
    member: { select: "all", insert: true, update: "own", delete: false },
    anon: { select: false, insert: false, update: false, delete: false },
  },
  dashboard: {
    staff: { select: "all", insert: true, update: "all", delete: true },
    member: { select: "all", insert: false, update: false, delete: false },
    anon: { select: false, insert: false, update: false, delete: false },
  },
};

export function readerRoom({ academyId, appId, userId, select, isStaff }) {
  if (isStaff || select === true) return `altapp:${academyId}:${appId}:all`;
  if (select === "own" && userId) return `altapp:${academyId}:${appId}:own:${userId}`;
  return "";
}

export function isStaffRole(role) {
  return role === "admin" || role === "writer";
}

/**
 * 공개 링크가 익명 주체에게 추가로 허용하는 작업.
 * submit은 추가만, read는 전체 읽기만 연다.
 */
export function anonymousRule(template, linkMode) {
  const base = RULES[template]?.anon || RULES.submission.anon;
  if (linkMode === "submit") {
    return { ...base, insert: true, select: false, update: false, delete: false };
  }
  if (linkMode === "read") {
    return { ...base, select: "all", insert: false, update: false, delete: false };
  }
  return base;
}

export function actorRule({ template, role, linkMode }) {
  if (linkMode) return anonymousRule(template, linkMode);
  if (isStaffRole(role)) return RULES[template].staff;
  if (role === "respondent") return RULES[template].member;
  return null;
}

/**
 * @returns {true|"own"|false}
 */
export function decideAction({ template, role, linkMode, action, writeOpen, isStaff }) {
  const rule = actorRule({ template, role: isStaff ? "admin" : role, linkMode });
  if (!rule) return false;
  if (!writeOpen && action !== "select" && !isStaff) return false;
  const value = rule[action];
  if (value === true || value === "all") return true;
  if (value === "own") return "own";
  return false;
}

export function isWriteOpen(form, app, now = Date.now()) {
  if (!app || app.status === "closed" || app.status === "draft" || app.isActive === false) return false;
  if (form?.isActive === false) return false;
  const openAt = form?.settings?.openAt ? new Date(form.settings.openAt).getTime() : null;
  const closeAt = form?.settings?.closeAt ? new Date(form.settings.closeAt).getTime() : null;
  if (openAt && now < openAt) return false;
  if (closeAt && now > closeAt) return false;
  return true;
}

export function canReadAsset({ purpose, publicSubject, asset, isStaff, selectScope, ownsRecord }) {
  if (isStaff) return true;
  if (purpose === "asset" || asset?.purpose === "asset") return selectScope !== false && selectScope != null;
  if (asset?.publicSubject && publicSubject && asset.publicSubject === publicSubject) return true;
  if (selectScope === true) return true;
  if (selectScope === "own") return !!ownsRecord;
  return false;
}

/**
 * 화면 설정(누가 남기고, 누구 내용을 보는지)을 저장용 템플릿으로 바꿉니다.
 * staff 는 학생 쓰기를 닫고, members+all 은 서로의 내용을 엽니다.
 */
export function policyFromShare({ whoCanSubmit, whoCanSee } = {}) {
  if (whoCanSubmit === "staff") return "dashboard";
  if (whoCanSee === "all") return "shared";
  return "submission";
}

export function shareFromPolicy(template) {
  if (template === "shared") return { whoCanSubmit: "members", whoCanSee: "all" };
  if (template === "dashboard") return { whoCanSubmit: "staff", whoCanSee: "all" };
  return { whoCanSubmit: "members", whoCanSee: "own" };
}

export function sanitizeCollectionName(name) {
  const value = String(name || "").trim();
  if (!COLLECTION_NAME_RE.test(value)) {
    const error = new Error("기록 이름이 올바르지 않습니다.");
    error.code = "VALIDATION";
    throw error;
  }
  return value;
}

export function sanitizeFields(fields) {
  if (!Array.isArray(fields)) return [];
  if (fields.length > LIMITS.fields) {
    const error = new Error("필드가 너무 많습니다.");
    error.code = "VALIDATION";
    throw error;
  }
  const seen = new Set();
  return fields.map((field) => {
    const key = String(field?.key || "").trim();
    if (!FIELD_KEY_RE.test(key) || seen.has(key)) {
      const error = new Error("필드 키가 올바르지 않습니다.");
      error.code = "VALIDATION";
      throw error;
    }
    seen.add(key);
    if (!FIELD_TYPES.includes(field?.type)) {
      const error = new Error("필드 타입이 올바르지 않습니다.");
      error.code = "VALIDATION";
      throw error;
    }
    return {
      key,
      label: String(field?.label || key).slice(0, 80),
      type: field.type,
      required: !!field?.required,
    };
  });
}

function invalid(message) {
  const error = new Error(message);
  error.code = "VALIDATION";
  return error;
}

function coerceValue(field, value) {
  if (value == null || value === "") {
    if (field.required) throw invalid(`${field.key} 값이 필요합니다.`);
    return undefined;
  }
  if (field.type === "string" || field.type === "file" || field.type === "relation") {
    if (typeof value !== "string") throw invalid(`${field.key} 값이 올바르지 않습니다.`);
    if (value.length > 4000) throw invalid(`${field.key} 값이 너무 깁니다.`);
    return value;
  }
  if (field.type === "number") {
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(number)) throw invalid(`${field.key} 값이 올바르지 않습니다.`);
    return number;
  }
  if (field.type === "boolean") {
    if (typeof value !== "boolean") throw invalid(`${field.key} 값이 올바르지 않습니다.`);
    return value;
  }
  if (field.type === "date") {
    const time = new Date(value).getTime();
    if (!Number.isFinite(time)) throw invalid(`${field.key} 값이 올바르지 않습니다.`);
    return new Date(time).toISOString();
  }
  throw invalid(`${field.key} 값이 올바르지 않습니다.`);
}

/**
 * 선언된 필드만 남긴다. partial이면 없는 키는 유지하지 않고 전달된 키만 검사한다.
 */
export function sanitizeRecordData(fields, input, { partial = false } = {}) {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const known = new Map((fields || []).map((field) => [field.key, field]));
  const next = {};
  for (const key of Object.keys(source)) {
    const field = known.get(key);
    if (!field) continue;
    const value = coerceValue(
      { key: field.key, type: field.type, required: partial ? false : !!field.required },
      source[key]
    );
    if (value !== undefined) next[key] = value;
  }
  if (!partial) {
    for (const field of fields || []) {
      if (field.required && !(field.key in next)) {
        throw invalid(`${field.key} 값이 필요합니다.`);
      }
    }
  }
  const bytes = Buffer.byteLength(JSON.stringify(next));
  if (bytes > LIMITS.recordBytes) throw invalid("기록이 너무 큽니다.");
  return next;
}

export function sanitizeFilters(fields, filters) {
  if (filters == null) return [];
  if (!Array.isArray(filters) || filters.length > LIMITS.filters) {
    throw invalid("필터가 올바르지 않습니다.");
  }
  const known = new Set((fields || []).map((field) => field.key));
  const ops = new Set(["eq", "ne", "gt", "gte", "lt", "lte", "contains"]);
  return filters.map((filter) => {
    if (!known.has(filter?.field) || !ops.has(filter?.op)) {
      throw invalid("필터가 올바르지 않습니다.");
    }
    return { field: filter.field, op: filter.op, value: filter.value };
  });
}

export function mongoCompare(op, value) {
  if (op === "eq") return value;
  if (op === "ne") return { $ne: value };
  if (op === "gt") return { $gt: value };
  if (op === "gte") return { $gte: value };
  if (op === "lt") return { $lt: value };
  if (op === "lte") return { $lte: value };
  if (op === "contains") {
    const raw = String(value || "").slice(0, 80);
    const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return { $regex: escaped, $options: "i" };
  }
  return value;
}

/**
 * Alter 설정 카드(setup) 입력 정리
 *
 * 설정 카드로 시작한 요청의 설정 요약을 사용자 메시지에 기록용으로 저장한다.
 * 표시 전용 값이므로 서버는 의미를 해석하지 않고, 허용 목록·길이·크기만 제한한다.
 * 잘못된 입력은 요청을 실패시키지 않고 null로 버린다(로그만 남김).
 * 학생 이름·id는 받지 않는다(개수만). 지침은 id만 저장한다.
 */
import { logger } from "../log/logger.js";
import { SKILL_IDS } from "./aiSkills.js";
import { ACTIVITY_MUST, BASIS_NAMES, IMAGE_RATIOS, IMAGE_STYLES, IMAGE_USES, imageNames, shapeNames } from "./aiAlterPublic.js";
import { DECK_LOOKS, SITE_LOOKS } from "./aiDrafts/kernel/index.js";

/** 로그 전용 이유 코드 (클라이언트에 노출하지 않음) */
export const ALTER_SETUP_INVALID = "ALTER_SETUP_INVALID";

/**
 * 설정 카드를 쓰는 스킬 → prepKind 짝.
 * `runAlter`의 SSE 응답 스킬 목록과 같다(함께 사용).
 */
export const ALTER_PREP_SKILL_KINDS = Object.freeze({
  [SKILL_IDS.SYLLABUS_DRAFT]: "syllabus",
  [SKILL_IDS.EVALUATION_DRAFT]: "evaluation",
  [SKILL_IDS.ARCHIVE_DRAFT]: "archive",
  [SKILL_IDS.DOCUMENT_DRAFT]: "document",
  [SKILL_IDS.DOCUMENT_REVIEW]: "document-review",
  [SKILL_IDS.FORM_RESPONSE_DRAFT]: "form-response",
  [SKILL_IDS.ACTIVITY_DRAFT]: "activity",
  [SKILL_IDS.FORM_DRAFT]: "form",
  [SKILL_IDS.DECK_DRAFT]: "deck",
  [SKILL_IDS.SHEET_DRAFT]: "sheet",
  [SKILL_IDS.SITE_DRAFT]: "site",
  [SKILL_IDS.IMAGE_DRAFT]: "image",
  [SKILL_IDS.ASSESSMENT_GRADE]: "assessment-grade",
  [SKILL_IDS.SEARCH]: "search",
});

/** 설정 카드(prep)를 쓰는 스킬인지. 이 스킬들은 SSE로 응답한다. */
export const isAlterPrepSkill = (skill) =>
  typeof skill === "string" &&
  Object.prototype.hasOwnProperty.call(ALTER_PREP_SKILL_KINDS, skill);

/** 허용하는 option key. 이 외의 키(예: studentNames)는 버린다. */
export const ALTER_SETUP_OPTION_KEYS = Object.freeze([
  "seasonScope",
  "writeMode",
  "docType",
  "formType",
  "deckMode",
  "deckMood",
  "deckPictures",
  "sheetPlace",
  "imageStyle",
  "imageRatio",
  "imageUse",
  "look",
  "shape",
  "basis",
  "mustHave",
  "scope",
  "fillEmptyOnly",
  "targetFields",
  "contextFields",
  "targetFieldCount",
  "studentCount",
  "guidelineCount",
  "learningCount",
]);

/** 개수 키: 값은 숫자 문자열만 허용 (학생 이름 등이 섞이지 않게) */
const COUNT_OPTION_KEYS = new Set([
  "targetFieldCount",
  "studentCount",
  "guidelineCount",
  "learningCount",
]);

/**
 * 선택지형 키의 허용 표시값. 클라이언트는 표시 문구를 보내므로 그 문구만 받는다.
 * 출처: frontend `alterUi/setupCard.ts`의 optionsFor, `alterUi/draftUi.ts`의
 * DOCUMENT_DOC_TYPES·ACTIVITY_FORM_TYPES·adminFormTypeLabel, 서버 aiSkills.js 같은 이름의 목록.
 * 목록에 없는 값이면 그 option만 버린다(label은 자유 문구).
 */
export const ALTER_SETUP_OPTION_VALUES = Object.freeze({
  seasonScope: Object.freeze(["현재 학기", "활성 학기 전부"]),
  writeMode: Object.freeze([
    "새 작성",
    "다듬기",
    "선택 학생 동일 문구",
    "학생별 차별 작성",
  ]),
  scope: Object.freeze(["미작성 행만", "전체"]),
  // 빈 칸만 채울지 (프론트 setupCard.ts optionsFor와 같은 값)
  fillEmptyOnly: Object.freeze([
    "예",
    "아니요 · 종합 재작성",
    "아니요 · 덮어쓰기 가능",
    "아니요 · 덮어쓰기",
  ]),
  // 문서 형태. 앞은 지금 고르는 것, 뒤는 이름을 바꾸기 전 화면이 보내던 것
  docType: Object.freeze([...shapeNames("document"), "매뉴얼·안내", "매뉴얼·안내문", "체크리스트", "표 중심 안내", "학습 자료", "일반 문서"]),
  deckMode: Object.freeze(["짜임", "자유"]),
  deckPictures: Object.freeze(["그림 찾기", "그림 없이"]),
  sheetPlace: Object.freeze(["지금 시트", "새 시트"]),
  // 그림 설정: 이름은 alter/core/imageWords.js 한 곳에 있다
  imageStyle: Object.freeze(imageNames(IMAGE_STYLES)),
  imageRatio: Object.freeze(imageNames(IMAGE_RATIOS)),
  imageUse: Object.freeze(imageNames(IMAGE_USES)),
  look: Object.freeze(["알아서", "글만", "스타일 없이", ...new Set([...SITE_LOOKS, ...DECK_LOOKS].map(({ name }) => name))]),
  // 활동 형태(뒤의 셋은 옛 이름)와 관리 양식 종류
  formType: Object.freeze([...shapeNames("activity"), "체크리스트", "인터랙티브(학습 도구)", "일반 활동", "강의계획서", "출력", "시간표", "기타 양식"]),
  // 발표·시트·홈페이지·양식의 형태
  shape: Object.freeze(shapeNames("deck", "sheet", "site", "form")),
});

/** 여럿을 고르는 줄. 값은 이름을 「, 」로 이은 글이고, 아는 이름만 남긴다. */
const LIST_OPTION_VALUES = Object.freeze({
  basis: new Set([...BASIS_NAMES, "웹 그림"]),
  mustHave: new Set(ACTIVITY_MUST.map(({ name }) => name)),
});

export const ALTER_SETUP_LIMITS = Object.freeze({
  titleLength: 40,
  partLength: 40,
  partCount: 8,
  optionCount: 12,
  optionLabelLength: 30,
  optionValueLength: 80,
  guidelineIdCount: 30,
  maxBytes: 4096,
});

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;
const COUNT_VALUE_RE = /^\d{1,6}$/;

const isPlainObject = (v) =>
  v != null && typeof v === "object" && !Array.isArray(v);

/** 문자열·숫자·불리언만 문자열로 바꾼다. 그 외(객체 등)는 빈 문자열. */
const toText = (v, max) => {
  if (typeof v === "string") return v.trim().slice(0, max);
  if (typeof v === "number" && Number.isFinite(v))
    return String(v).slice(0, max);
  if (typeof v === "boolean") return String(v);
  return "";
};

const normalizeParts = (parts) =>
  (Array.isArray(parts) ? parts : [])
    .filter((p) => typeof p === "string")
    .map((p) => p.trim().slice(0, ALTER_SETUP_LIMITS.partLength))
    .filter(Boolean)
    .slice(0, ALTER_SETUP_LIMITS.partCount);

const isAllowedOptionValue = ({ key, value }) => {
  if (COUNT_OPTION_KEYS.has(key)) return COUNT_VALUE_RE.test(value);
  if (LIST_OPTION_VALUES[key]) return !!value;
  const allowed = ALTER_SETUP_OPTION_VALUES[key];
  return !allowed || allowed.includes(value);
};

const optionText = ({ key, value }) => {
  const known = LIST_OPTION_VALUES[key];
  const text = toText(value, ALTER_SETUP_LIMITS.optionValueLength);
  return known ? text.split(", ").filter((one) => known.has(one)).join(", ") : text;
};

const normalizeOptions = (options) =>
  (Array.isArray(options) ? options : [])
    .filter((o) => isPlainObject(o) && ALTER_SETUP_OPTION_KEYS.includes(o.key))
    .map((o) => ({
      key: o.key,
      label: toText(o.label, ALTER_SETUP_LIMITS.optionLabelLength),
      value: optionText(o),
    }))
    .filter(isAllowedOptionValue)
    .slice(0, ALTER_SETUP_LIMITS.optionCount);

const normalizeGuidelineIds = (ids) =>
  (Array.isArray(ids) ? ids : [])
    .filter((id) => typeof id === "string" && OBJECT_ID_RE.test(id))
    .slice(0, ALTER_SETUP_LIMITS.guidelineIdCount);

const byteSize = (v) => Buffer.byteLength(JSON.stringify(v), "utf8");

/** 요청에서 온 값을 로그에 넣을 때: 문자열화 실패 방지, 40자, 공백·개행은 한 칸으로 */
export const toLogValue = (v) => {
  try {
    return String(v).slice(0, 40).replace(/\s/g, " ");
  } catch {
    return "[unprintable]";
  }
};

const drop = (reason) => {
  logger.warn(`alter setup dropped: ${ALTER_SETUP_INVALID} ${reason}`);
  return null;
};

/**
 * 클라이언트가 보낸 설정 카드 요약을 저장 가능한 형태로 정리한다.
 * @param {unknown} raw req.body.setup
 * @param {{ skill: string }} opts 실행 skill (확정된 값)
 * @returns {null | {
 *   skill: string, prepKind: string, title: string, parts: string[],
 *   options: { key: string, label: string, value: string }[],
 *   guidelineIds: string[]
 * }}
 */
export const normalizeAlterSetup = (raw, { skill } = {}) => {
  // 보내지 않은 경우는 정상 — 로그 없이 null
  if (raw == null) return null;
  if (!isPlainObject(raw)) return drop("not an object");
  if (!isAlterPrepSkill(skill)) {
    return drop(`skill not allowed: ${toLogValue(skill)}`);
  }
  if (raw.skill !== skill) return drop("skill mismatch");
  if (raw.prepKind !== ALTER_PREP_SKILL_KINDS[skill]) {
    return drop("prepKind mismatch");
  }

  const setup = {
    skill,
    prepKind: raw.prepKind,
    title: toText(raw.title, ALTER_SETUP_LIMITS.titleLength),
    parts: normalizeParts(raw.parts),
    options: normalizeOptions(raw.options),
    guidelineIds: normalizeGuidelineIds(raw.guidelineIds),
  };

  if (byteSize(setup) <= ALTER_SETUP_LIMITS.maxBytes) return setup;
  const withoutOptions = { ...setup, options: [] };
  if (byteSize(withoutOptions) <= ALTER_SETUP_LIMITS.maxBytes) {
    logger.warn(
      `alter setup options dropped: ${ALTER_SETUP_INVALID} over size limit`,
    );
    return withoutOptions;
  }
  return drop("over size limit");
};

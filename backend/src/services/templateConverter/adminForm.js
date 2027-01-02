/**
 * 관리자 양식(시간표·강의계획서·출력) 변환기(#2778). 복제와 템플릿이 양식을 옮겨 적는 한 곳이다.
 *
 * 옮기는 것은 `type`·`title`·`data`뿐이다(화면의 「JSON 파일로 올리기」가 읽는 키와 같다).
 * 작성자, 열람 권한과 예외의 사람, 발급 설정의 결재자, 보관 상태, 번호·시각은 싣지 않는다.
 *
 * `data`(편집기 블록 배열)에서 고치는 것:
 *  - 화면 내부 정보 키(`__reactFiber$…`·`__reactProps$…` 등)를 지운다.
 *  - 자료 연결 경로의 옛 표기(`학교/evaluation/1학기/점수`)를 지금 표기(`학교//evaluation//1학기/점수`)로 바꾼다.
 *  - 템플릿으로 내보낼 때 경로 맨 앞의 학교 아이디를 자리표시로 바꾸고, 받을 때 대상 학교의 아이디로 바꾼다.
 * 경로가 있는 자리: 표 칸의 `dataText[].location`, 블록의 `dataRepeat.by`, 그래프 블록의 `source`.
 * 이름만 가리키는 조건(`dataFilter` 등의 `by`·`value`)에는 학교 아이디가 없어 손대지 않는다.
 * DB를 읽거나 쓰지 않는다.
 */
import { converterError } from "./boardActivity.js";
import { ADMIN_FORM_TYPES } from "../../constants/templates.js";

export const ADMIN_FORM_PURPOSES = Object.freeze(["clone", "template"]);

/** 템플릿 안에서 학교 아이디가 있던 자리. 학교 아이디는 영문·숫자뿐이라(utils/validate.js) 겹치지 않는다. */
export const SCHOOL_ID_PLACEHOLDER = "{{schoolId}}";

const SCHOOL_ID = "[a-zA-Z0-9]{2,20}|\\{\\{schoolId\\}\\}";
const SECTIONS = "archive|evaluation|issue|student";
const NEW_PATH = new RegExp(`^(${SCHOOL_ID})//(${SECTIONS})(//[\\s\\S]*)?$`);
const OLD_PATH = new RegExp(`^(${SCHOOL_ID})/(archive|evaluation)(?:/([\\s\\S]*))?$`);
/** React가 DOM 요소에 붙이는 키. 예전 편집기가 요소를 통째로 저장해 양식에 남았다(조사 문서 2.6). */
const SCREEN_KEY = /^(__react|_reactListening)/;

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const plainOf = (value) => JSON.parse(JSON.stringify(value ?? null));

/**
 * 옛 `/` 표기를 `//` 표기로. `/`를 통째로 바꾸지 않는다 — `1학기/성취도`·`연도별/세특`의 `/`는 항목 이름의 일부다.
 * 평가는 앞의 두 구분자, 기록은 앞의 세 구분자(학교·archive·기록 양식·칸)만 바꾼다.
 * @returns {string|null} 자료 연결 경로가 아니면 null
 */
const modernPath = (path) => {
  if (NEW_PATH.test(path)) return path;
  if (path.includes("//")) return null;
  const old = OLD_PATH.exec(path);
  if (!old) return null;
  const [, school, section, rest] = old;
  if (rest === undefined || rest === "") return `${school}//${section}`;
  if (section === "evaluation") return `${school}//${section}//${rest}`;
  const cut = rest.indexOf("/");
  return cut < 0 ? `${school}//${section}//${rest}` : `${school}//${section}//${rest.slice(0, cut)}//${rest.slice(cut + 1)}`;
};

/**
 * 자료 연결 경로 하나를 고친다. 경로가 아닌 글자는 그대로 돌려준다.
 * @param {unknown} path
 * @param {string} [schoolId] 주면 경로 맨 앞(학교 아이디나 자리표시)을 이 값으로 바꾼다
 */
export const rewriteDataPath = (path, schoolId) => {
  if (typeof path !== "string") return path;
  const modern = modernPath(path);
  if (modern === null) return path;
  return schoolId ? modern.replace(new RegExp(`^(${SCHOOL_ID})//`), () => `${schoolId}//`) : modern;
};

/**
 * 지금 표기(`학교//archive//기록 양식//칸`, `학교//evaluation//1학기/성취도`)의 경로를 조각으로 읽는다. 맞추기(packMatch.js)가 쓴다.
 * @param {unknown} path
 * @returns {{ school: string, section: "archive"|"evaluation"|"issue"|"student", rest: string } | null} 자료 연결 경로가 아니면 null. rest는 갈래 뒤의 글자(없으면 "")
 */
export const parseDataPath = (path) => {
  const found = typeof path === "string" ? NEW_PATH.exec(path) : null;
  return found ? { school: found[1], section: found[2], rest: (found[3] || "").slice(2) } : null;
};

/** 화면 내부 정보 키를 지운다. 그 키만 들어 있던 목록 원소(통째로 저장된 요소)는 원소째 뺀다. */
const withoutScreenKeys = (value) => {
  if (Array.isArray(value)) {
    return value.filter((item) => !(isRecord(item) && Object.keys(item).length > 0 && Object.keys(item).every((key) => SCREEN_KEY.test(key)))).map(withoutScreenKeys);
  }
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !SCREEN_KEY.test(key))
      .map(([key, inner]) => [key, withoutScreenKeys(inner)])
  );
};

/** 블록 하나에서 자료 연결 경로가 있는 자리마다 mapPath를 건다. */
export const mapBlockPaths = (block, mapPath) => {
  if (!isRecord(block) || !isRecord(block.data)) return block;
  const mapCell = (cell) => {
    if (!isRecord(cell) || !Array.isArray(cell.dataText)) return cell;
    return { ...cell, dataText: cell.dataText.map((piece) => (isRecord(piece) && "location" in piece ? { ...piece, location: mapPath(piece.location) } : piece)) };
  };
  const data = { ...block.data };
  if (isRecord(data.dataRepeat) && "by" in data.dataRepeat) data.dataRepeat = { ...data.dataRepeat, by: mapPath(data.dataRepeat.by) };
  if (block.type === "chart" && "source" in data) data.source = mapPath(data.source);
  if (Array.isArray(data.table)) data.table = data.table.map((row) => (Array.isArray(row) ? row.map(mapCell) : row));
  return { ...block, data };
};

const cleanData = (data, mapPath) => withoutScreenKeys(Array.isArray(data) ? data : []).map((block) => mapBlockPaths(block, mapPath));

const usesPlaceholder = (data) => JSON.stringify(data).includes(`${SCHOOL_ID_PLACEHOLDER}//`);

/**
 * 저장된 관리자 양식을 옮길 모양으로.
 * @param {object} form Form 문서 또는 lean 객체
 * @param {"clone"|"template"} purpose clone은 같은 학원 안의 복제라 학교 아이디를 그대로 둔다
 * @returns {{ type: string, title: string, data: object[] }}
 */
export const exportAdminForm = (form, purpose) => {
  if (!ADMIN_FORM_PURPOSES.includes(purpose)) throw converterError("UNKNOWN_PURPOSE");
  const source = plainOf(form);
  if (!isRecord(source) || !ADMIN_FORM_TYPES.includes(source.type)) throw converterError("UNSUPPORTED_KIND");
  return {
    type: source.type,
    title: typeof source.title === "string" ? source.title : "",
    data: cleanData(source.data, (path) => rewriteDataPath(path, purpose === "template" ? SCHOOL_ID_PLACEHOLDER : undefined)),
  };
};

/**
 * 옮길 모양을 새 양식에 넣을 값으로.
 * @param {object} portable
 * @param {{ schoolId?: string }} [options] 받는 학교의 학교 아이디(School.schoolId). 자리표시가 있으면 꼭 있어야 한다
 * @returns {{ type: string, title: string, data: object[] }}
 * @throws 변환기 오류(code: INVALID_FILE | UNSUPPORTED_KIND | SCHOOL_REQUIRED)
 */
export const importAdminForm = (portable, options = {}) => {
  if (!isRecord(portable) || !Array.isArray(portable.data)) throw converterError("INVALID_FILE");
  if (!ADMIN_FORM_TYPES.includes(portable.type)) throw converterError("UNSUPPORTED_KIND");
  const cleaned = cleanData(plainOf(portable.data), (path) => rewriteDataPath(path));
  if (usesPlaceholder(cleaned) && !options.schoolId) throw converterError("SCHOOL_REQUIRED");
  // 자리표시가 든 경로만 대상 학교로 바꾼다. 같은 학원 안의 복제는 원래 학교 아이디를 그대로 둔다.
  const fill = (path) => (typeof path === "string" && path.startsWith(`${SCHOOL_ID_PLACEHOLDER}//`) ? rewriteDataPath(path, options.schoolId) : path);
  return {
    type: portable.type,
    title: typeof portable.title === "string" ? portable.title : "",
    data: options.schoolId ? cleaned.map((block) => mapBlockPaths(block, fill)) : cleaned,
  };
};

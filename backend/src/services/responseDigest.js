/**
 * 활동 응답 하나를 목록에서 알아보고 찾기 위한 글: 제목과 검색용 본문.
 * 화면의 내 응답 찾기(frontend pages/boards/altBoard/myResponseSearch.ts, sheetApprovalList.ts의 approvalRowFieldTitle)와
 * 같은 규칙이다. 「불러오기」 목록은 여러 양식의 응답을 쪽 단위로 읽으므로 서버에서 만든다.
 */
import { replaceTags } from "../utils/htmlText.js";

/** 글로 찾을 수 없거나 결재·회람처럼 남이 채우는 칸은 뺀다. */
const SKIPPED_TYPES = new Set(["approval", "circulation", "content", "file", "aiChat"]);
const TITLE_SKIPPED_TYPES = new Set(["approval", "circulation", "content"]);
const TITLE_FIELD_TYPES = new Set(["text", "textarea", "select"]);
const TITLE_FIELD_LABEL = "제목";

/** 머리(형식 이름)의 길이를 묶어, 「data:」가 이어진 글에서도 자리마다 끝까지 훑지 않는다. */
const DATA_URI = /data:[^\s)"']{0,100};base64,[A-Za-z0-9+/=]+/g;
const MARKDOWN_MARKS = /[#*_>`~|[\]()!]+/g;

const trimmed = (value) => (typeof value === "string" ? value.trim() : "");

/** 칸의 값을 읽을 수 있는 글로. 사람은 이름(아이디), 선택지는 값이나 이름. */
const readable = (value) => {
  if (value == null || value === "") return "";
  if (["string", "number", "boolean"].includes(typeof value)) return String(value);
  if (Array.isArray(value)) return value.map(readable).filter(Boolean).join(", ");
  if (typeof value !== "object") return "";
  const name = trimmed(value.userName);
  const id = trimmed(value.userId);
  if (name || id) return name && id ? `${name} (${id})` : name || id;
  return trimmed(value.value) || trimmed(value.label);
};

const plain = (text) => replaceTags(text.replace(DATA_URI, " "));
const oneLine = (text) => text.replace(/\s+/g, " ").trim();

/** 응답의 제목: 「제목」 칸 → 첫 단답·장문·선택 칸. 없으면 빈 문자열. */
export const responseTitle = (data, fields) => {
  const candidates = (fields || []).filter((field) => !TITLE_SKIPPED_TYPES.has(field.type));
  const textOf = (field) => (field ? oneLine(plain(readable(data?.[String(field._id)]))) : "");
  return (
    textOf(candidates.find((field) => trimmed(field.label) === TITLE_FIELD_LABEL)) ||
    textOf(candidates.find((field) => TITLE_FIELD_TYPES.has(field.type)))
  );
};

/** 응답에서 검색할 글(소문자 한 줄). 그림 데이터와 태그·서식 기호는 지운다. extra는 양식 제목처럼 함께 찾을 글. */
export const responseSearchText = (data, fields, extra = []) => {
  const parts = [...extra];
  for (const field of fields || []) {
    if (SKIPPED_TYPES.has(field.type)) continue;
    if (field.permission && field.permission !== "respondent") continue;
    const text = readable(data?.[String(field._id)]);
    if (text) parts.push(text);
  }
  return oneLine(plain(parts.join(" ")).replace(MARKDOWN_MARKS, " ")).toLowerCase();
};

/** 검색어를 낱말로 나눈다. 빈 검색어는 빈 목록. */
export const queryWords = (query) =>
  oneLine(typeof query === "string" ? query : "")
    .toLowerCase()
    .split(" ")
    .filter(Boolean);

/** 낱말이 모두 들어 있으면 맞는 응답이다. */
export const matchesWords = (text, words) => words.every((word) => text.includes(word));

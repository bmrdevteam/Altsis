/**
 * 이 대화에서 사용자가 이미 준 것·받은 것(#2852, #2853).
 *
 * 답과 초안을 살피는 단계가 이번 말만 근거로 보았다. 그래서 「더 짧게 표로」라는 말에 앞에서 정한 날짜와 시각을 「근거 없는
 * 값」이라며 지웠고(#2852), 첨부한 표로 안내 문구를 쓰면 「찾아보지 않고 없다고 했다」며 학교 자료를 뒤지게 했다(#2853).
 * 기안·수업·평가 일은 자료를 앞에서 주고 여러 번 고치므로, 근거는 이번 말이 아니라 대화 전체다.
 */
const textOf = (row) => (typeof row?.content === "string" ? row.content : "");
const fileText = (files) => (Array.isArray(files) ? files : []).map((file) => String(file?.text || "")).filter(Boolean);

/** 앞에서 오간 글과 첨부 파일의 글(조각 목록, 오래된 것부터). 값이 근거 있는지 코드가 견줄 때 쓴다. */
export const settledTexts = ({ history, files } = {}) => [...(Array.isArray(history) ? history.map(textOf).filter(Boolean) : []), ...fileText(files)];

const HISTORY_CHARS = 8000;
const FILES_CHARS = 6000;
/** 검토 모델에 싣는 만큼 자른 것. 대화는 뒤(최근)를, 파일은 앞을 남긴다. */
export const settledExcerpt = ({ history, files } = {}) =>
  [settledTexts({ history }).join("\n\n").slice(-HISTORY_CHARS), fileText(files).join("\n\n").slice(0, FILES_CHARS)].filter(Boolean).join("\n\n");

/** 사용자가 자료를 여러 줄로 준 말인가(부탁 한 줄 + 자료 두 줄부터). */
export const givesMaterial = (message) => String(message || "").split("\n").filter((line) => line.trim()).length >= 3;

/** 앞에서 준 자료로 일하는 대화인가: 첨부 파일이 있거나, 앞선 사용자 말에 자료가 있었다. */
export const worksOnGiven = ({ history, files } = {}) =>
  fileText(files).length > 0 || (Array.isArray(history) && history.some((row) => row?.role === "user" && givesMaterial(textOf(row))));

const lineKey = (line) => line.replace(/[\d\s\p{P}\p{S}]/gu, "");
const MIN_GIVEN_LINES = 4;
/**
 * 사용자가 이번 말에 준 글을 그 틀 그대로 고쳐 쓴 초안인가(작년 계획서를 올해 것으로). 준 글의 줄이 초안에 대부분 남아 있는지로
 * 본다. 숫자와 부호는 바꾸라고 한 값일 수 있어 빼고 견준다.
 */
export const reworksGiven = (request, draft) => {
  const body = lineKey(String(draft || ""));
  const keys = String(request || "").split("\n").map(lineKey).filter((key) => key.length >= 4);
  return keys.length >= MIN_GIVEN_LINES && keys.filter((key) => body.includes(key)).length >= keys.length * 0.6;
};

/**
 * 지금 화면에 보이는 값 가운데 물은 말이 든 줄(#1356).
 *
 * 플랜 화면에 「AI 모델: Gemini 3.5 Flash Lite」가 보이는데, 「선택된 AI 모델이 뭐야?」에 설정 찾기가 맞는 설정이 없다고
 * 돌아오자 답이 「확인하는 기능이 없다」고 했다. 읽기 도구가 못 찾았을 때 화면이 보낸 값(입력 칸·선택 상태·화면 글자)에
 * 그 말이 있으면 함께 돌려준다. 화면에 이미 보이는 것만 읽고 서버에서 새로 불러오지 않는다.
 */

const STOP = new Set(["우리", "학교", "지금", "현재", "선택된", "선택한", "알려", "알려줘", "뭐야", "무엇", "어떤", "어디", "보여", "확인", "화면", "이거", "여기", "있어", "있나"]);
const LINE_MAX = 160;
const OUT_MAX = 6;
// 입력 칸·선택 상태는 화면 글자보다 지금 값에 가깝다.
const FIELD_ORDER = ["입력 칸", "선택 상태", "화면 글자"];
// 낱말 끝 조사(긴 것 먼저). 정규식 대신 목록으로 뗀다.
const PARTICLES = ["이에요", "인가요", "에서", "으로", "이야", "이", "가", "은", "는", "을", "를", "의", "도", "만", "로"];
const OFF_ENDS = [": 꺼짐", ":꺼짐"];

const stripParticle = (word) => {
  const tail = PARTICLES.find((p) => word.length > p.length + 1 && word.endsWith(p));
  return tail ? word.slice(0, -tail.length) : word;
};

/** 물은 말의 낱말(조사 떼고 두 글자 이상). */
export const askWords = (text) =>
  [...new Set(String(text || "").split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 2))]
    .map(stripParticle)
    .filter((word) => word.length >= 2 && !STOP.has(word));

const snapshotFields = (ctx) => {
  const items = ctx?.pageContext?.chatSnapshot?.items;
  return (Array.isArray(items) ? items : []).map((item) => (item && typeof item.fields === "object" ? item.fields : {}));
};

/**
 * @param {object} ctx 도구 ctx(pageContext.chatSnapshot)
 * @param {string} text 물은 말
 * @returns {string[]} 화면의 줄(꺼진 고르기 칸은 뺌)
 */
export const screenValueLines = (ctx, text) => {
  const words = askWords(text).map((word) => word.toLowerCase());
  if (!words.length) return [];
  const out = [];
  for (const fields of snapshotFields(ctx)) {
    for (const key of FIELD_ORDER) {
      for (const raw of String(fields[key] || "").split("\n")) {
        const line = raw.replace(/\s+/g, " ").trim().slice(0, LINE_MAX);
        if (!line || OFF_ENDS.some((end) => line.endsWith(end)) || out.includes(line)) continue;
        const lower = line.toLowerCase();
        if (words.some((word) => lower.includes(word))) out.push(line);
        if (out.length >= OUT_MAX) return out;
      }
    }
  }
  return out;
};

/** 못 찾은 결과에 덧붙일 문장. 화면에 맞는 값이 없으면 "". */
export const screenValueNote = (ctx, text) => {
  const lines = screenValueLines(ctx, text);
  return lines.length
    ? ` 지금 화면에 보이는 값: ${lines.map((line) => `「${line}」`).join(", ")}. 기능이 없다고 하지 말고 이 화면 값으로 답하세요.`
    : "";
};

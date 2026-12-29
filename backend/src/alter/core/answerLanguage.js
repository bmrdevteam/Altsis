/**
 * 답할 언어를 정하는 한 곳(#2735). 턴 안내·스킬 줄·답 끝 문장·문서 언어가 모두 이 판단을 쓴다.
 *
 * 영어로 부탁해도 한글 이름이 한 글자라도 있으면 한국어로 답했다(「Rename the activity "과학 탐구" to …」).
 * 이름은 문장이 아니다. 따옴표 안의 글·화면에 있는 이름·주소를 뺀 **문장의 뼈대**가 어느 글자인지로 정한다.
 * 조사·어미 낱말 목록을 두지 않고 글자 종류와 낱말 자리만 본다(.github/scripts/check-korean-regex.mjs).
 *
 *   남은 글                                   → 언어
 *   한글 낱말만                               → ko
 *   라틴 낱말만, 셋 이상(뺀 이름이 있으면 하나) → en
 *   가나가 있고 한글이 없음                   → ja
 *   섞임: 처음과 끝이 한글                    → ko  (이 activity 비공개로 바꿔 줘)
 *   섞임: 처음과 끝이 라틴, 라틴 낱말이 셋 이상이고 한글 낱말보다 많음 → en  (Rename 과학 탐구 to Science)
 *   섞임: 처음과 끝이 다르고 라틴 낱말이 셋 이상이며 한글 낱말보다 많음 → 모름 (Unpublish the activity 과학 탐구)
 *   섞임: 그 밖                               → ko  (Google Classroom 연결해 줘)
 *   그 밖(ok, 이름뿐, 숫자뿐)                 → 모름
 *
 * 모르면 화면 언어 → 앞선 사용자 말 → 한국어 순이다. 영어 줄은 모델에 그대로 가는 강한 지시라,
 * 섞인 문장은 뼈대가 분명할 때만 영어로 본다(한국어로 보면 줄이 붙지 않아 예전과 같다).
 */

// 따옴표 안의 글. 곧은 작은따옴표는 낱말 안의 것(don't)과 가르려고 앞뒤 글자를 본다.
const QUOTED_RE =
  /```[\s\S]*?```|`[^`\n]*`|「[^」\n]*」|『[^』\n]*』|“[^”\n]*”|‘[^’\n]*’|"[^"\n]*"|(?<![\p{L}\p{N}])'[^'\n]+'(?![\p{L}\p{N}])/gu;
const ADDRESS_RE = /https?:\/\/\S+|\S+@\S+\.\S+/g;
const HANGUL_RE = /\p{Script=Hangul}/u;
const LATIN_RE = /\p{Script=Latin}/u;
const LATIN_WORD_RE = /\p{Script=Latin}{2,}/gu;
const KANA_RE = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;

const MIN_LATIN_WORDS = 3;

/** 이름을 긴 것부터 뺀다(짧은 이름이 긴 이름의 일부일 때 조각이 남지 않게). */
const withoutNames = (text, names) =>
  [...new Set((names || []).map((name) => String(name || "").trim()).filter((name) => name.length >= 2))]
    .sort((a, b) => b.length - a.length)
    .reduce((rest, name) => rest.split(name).join(" "), text);

/**
 * 문장만 보고 정한 언어. 정할 수 없으면 null.
 * @param {string} text
 * @param {{ names?: string[] }} [options] names: 화면에 있는 이름(문장에서 뺀다)
 * @returns {"ko"|"en"|"ja"|null}
 */
export const sentenceLanguage = (text, { names = [] } = {}) => {
  const whole = String(text ?? "");
  const unquoted = whole.replace(QUOTED_RE, " ").replace(ADDRESS_RE, " ");
  const frame = withoutNames(unquoted, names);
  const removedName = frame !== whole.replace(ADDRESS_RE, " ");
  const words = frame.split(/\s+/).filter((word) => HANGUL_RE.test(word) || LATIN_RE.test(word));
  const hangul = words.filter((word) => HANGUL_RE.test(word)).length;
  const latin = (frame.match(LATIN_WORD_RE) || []).length;
  if (!hangul) {
    if (KANA_RE.test(frame)) return "ja";
    return latin >= MIN_LATIN_WORDS || (latin >= 1 && removedName) ? "en" : null;
  }
  if (!latin) return "ko";
  const firstHangul = HANGUL_RE.test(words[0]);
  const lastHangul = HANGUL_RE.test(words[words.length - 1]);
  if (firstHangul && lastHangul) return "ko";
  if (latin < MIN_LATIN_WORDS || latin <= hangul) return firstHangul || lastHangul ? "ko" : null;
  return firstHangul || lastHangul ? null : "en";
};

/**
 * 이번 말에 답할 언어. 문장 → 화면 언어 → 앞선 사용자 말(가까운 것부터) → 한국어.
 * @param {{ message?: string, names?: string[], screenLocale?: string|null, earlier?: string[] }} turn
 *   earlier: 앞선 사용자 말(오래된 것부터)
 * @returns {"ko"|"en"|"ja"}
 */
export const answerLanguage = ({ message = "", names = [], screenLocale = null, earlier = [] } = {}) => {
  const own = sentenceLanguage(message, { names });
  if (own) return own;
  if (screenLocale === "ko" || screenLocale === "en") return screenLocale;
  for (let at = earlier.length - 1; at >= 0; at -= 1) {
    const said = sentenceLanguage(earlier[at], { names });
    if (said) return said;
  }
  return "ko";
};

// 학교 자료의 이름(수업·강의실·보드·사람)은 Altsis에서 찾는 열쇠라 옮기면 못 찾는다
// (2026-12-11 실측: 강의실 "만나1"을 "Meeting Room 1"로 옮김). 사용자가 따옴표로 준 글도 그대로 둔다(#2735).
const KEEP_NAMES_EN =
  " Keep names that come from Altsis data (classes, rooms, boards, forms, people) and any text the user put in quotation marks exactly as written, in Korean; do not translate them. Add an English gloss in parentheses only if it helps.";

// 되묻는 카드(askUser)의 물음과 보기도 답의 일부다. 줄에 「reply」만 있을 때 카드만 한국어로 나갔다
// (2026-12-25 햇살중 실측: 영어 부탁에 「…정말 지울까요?」 / 「네, 지웁니다」, #2754 시험 376).
// 계획 카드(agent/agentPlan.js)의 할 일·자리·단계 글도 같다(영어 부탁에 「시험용 보드 하나 삭제」, 시험 386).
const ASK_CARD_EN =
  " A question card or plan card you show the user is part of the reply: write its question, option labels, descriptions and plan text in English too.";

/**
 * 모델에 넘기는 언어 한 줄. 한국어 답·한국어 문서면 빈 문자열(프롬프트가 한국어라 줄이 필요 없다).
 * @param {{ reply: "ko"|"en"|"ja", doc?: "ko"|"en" }} languages reply: 답의 언어, doc: 문서·초안의 언어(없으면 답과 같음)
 */
export const languageLine = ({ reply, doc } = {}) => {
  if (reply === "ja") return "이번 질문은 일본어입니다. 일본어로 답하세요. Altsis 자료의 이름과 사용자가 따옴표로 준 글은 번역하지 않고 그대로 둡니다.";
  if (reply === "en") {
    return doc === "ko"
      ? `This request is in English. Write your reply in English, and write the document or draft in Korean as asked.${ASK_CARD_EN}${KEEP_NAMES_EN}`
      : `This request is in English. Write your reply and any document or draft in English.${ASK_CARD_EN}${KEEP_NAMES_EN}`;
  }
  return doc === "en" ? "이번 요청은 결과물을 영어로 원합니다. 문서·초안 본문은 영어로 쓰고, 대화 답은 한국어로 씁니다." : "";
};

/**
 * 쓰기 도구가 하지 않는 일. 도구마다 notFor에 "이런 요청은 이 도구로 대신하지 않는다"를 적는다.
 *
 * 2026-12-12 피클 측정(#797 #798): "수업을 폐강해 줘"에 폐강은 못 한다면서 정원을 「제한 없음」으로 바꾸는 카드를 냈고,
 * "'환경 과학'을 새로 개설해 줘"에는 없는 수업을 "이번 학기 담당 수업"이라 부르며 정원·강의실 설정을 권했다.
 * 할 수 없는 요청을 비슷한 다른 저장으로 바꿔 치우면, 카드를 누른 교사는 원한 것과 다른 결과를 얻는다.
 * 그래서 도구가 "이 요청은 내 일이 아니다"를 선언하고, 코드가 두 곳에서 쓴다:
 *  - 턴 앞 사실(notForNote): 모델이 대안 카드·빠른 답을 만들기 전에 할 수 없는 까닭과 갈 곳을 안다.
 *  - 카드 만들기(writeConfirm.proposeWrite): 그래도 그 도구를 부르면 카드를 만들지 않고 돌려보낸다.
 *
 * 한 칸: { asks: RegExp | words: string[], unless?: RegExp, onlyWhen?: (pageContext, message) => boolean, say: string }
 *  - asks: 사용자의 이번 말이 이 일을 시키는지. 정규식 대신 words(띄어쓰기를 지운 말에 든 낱말)로 적어도 된다
 *  - onlyWhen: 이 화면에서만 이 일로 읽는다(예: 보드 화면의 「양식 삭제」는 활동 삭제, core/formScreen.js)
 *  - unless: 같은 말에 이 도구가 하는 일도 분명히 있으면(예: "폐강 말고 정원만") 막지 않는다
 *  - say: 할 수 없는 까닭과 화면 위치(사용자에게 그대로 전할 수 있는 문장)
 */

/** 도구 정의의 notFor를 검사해 정리한다. 잘못 적으면 서버가 뜰 때 멈춘다. */
export const normalizeNotFor = (name, list) => {
  if (list === undefined) return [];
  if (!Array.isArray(list)) throw new Error(`${name} notFor 는 배열이어야 합니다.`);
  return list.map((row, index) => {
    const words = Array.isArray(row?.words) ? row.words.map((word) => String(word).replace(/\s+/g, "")).filter(Boolean) : null;
    if (!(row?.asks instanceof RegExp) && !words?.length) throw new Error(`${name} notFor[${index}].asks 는 정규식이어야 합니다(또는 words 낱말 목록).`);
    if (row.unless !== undefined && !(row.unless instanceof RegExp)) throw new Error(`${name} notFor[${index}].unless 는 정규식이어야 합니다.`);
    if (row.onlyWhen !== undefined && typeof row.onlyWhen !== "function") throw new Error(`${name} notFor[${index}].onlyWhen 은 함수여야 합니다.`);
    const say = String(row.say || "").trim();
    if (!say) throw new Error(`${name} notFor[${index}].say 가 비어 있습니다.`);
    return { asks: row.asks instanceof RegExp ? row.asks : null, words, unless: row.unless, ...(row.onlyWhen ? { onlyWhen: row.onlyWhen } : {}), say };
  });
};

const asked = (row, text) => {
  if (row.words) {
    const flat = text.replace(/\s+/g, "");
    if (row.words.some((word) => flat.includes(word))) return true;
  }
  if (!row.asks) return false;
  row.asks.lastIndex = 0;
  return row.asks.test(text);
};

const hits = (row, text, pageContext) => {
  if (!asked(row, text)) return false;
  if (row.onlyWhen && !row.onlyWhen(pageContext, text)) return false;
  if (!row.unless) return true;
  row.unless.lastIndex = 0;
  return !row.unless.test(text);
};

/** 이번 말이 이 도구가 하지 않는 일을 시키면 그 까닭들. 아니면 빈 배열. */
export const unsupportedAsks = (tool, message = "", pageContext = null) => {
  const text = String(message || "");
  if (!text.trim()) return [];
  return (Array.isArray(tool?.notFor) ? tool.notFor : []).filter((row) => hits(row, text, pageContext)).map((row) => row.say);
};

/** 카드를 만들지 않고 돌려보낼 때의 요약. */
export const notForSummary = (tool, says) =>
  `${says.join(" ")} 그래서 이 요청을 ${tool.label || tool.name}(다른 값 바꾸기) 카드로 대신하지 않습니다. 사용자에게 할 수 없는 까닭과 갈 곳만 알리세요.`;

/** 턴 앞 사실. 실린 쓰기 도구 가운데 이번 말이 그 도구가 하지 않는 일을 시키는 것만 모은다. */
export const notForNote = (tools = [], message = "", pageContext = null) => {
  const says = [];
  for (const tool of tools || []) for (const say of unsupportedAsks(tool, message, pageContext)) if (!says.includes(say)) says.push(say);
  if (!says.length) return "";
  return [
    "[이번 요청에서 Alter가 하지 않는 일]",
    ...says.map((say) => `- ${say}`),
    "이 일을 비슷한 다른 저장(다른 칸 바꾸기 카드, 그런 빠른 답)으로 바꿔 권하지 마세요. 요청에 나온 이름을 도구로 확인하기 전에는 학교에 이미 있는 것처럼 말하지 마세요.",
  ].join("\n");
};

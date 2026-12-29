/**
 * 추천 글: 답을 읽은 뒤 이어서 보낼 만한 부탁 하나. 화면의 빈 입력 칸에 흐리게 보이고, 사용자가 방향키로 넣어 보낸다.
 * 모델이 답 끝에 <next>부탁</next>으로 함께 적고(따로 부르지 않는다) 코드가 답에서 떼어 낸다(agent/nextAsk.js). No domain imports.
 *
 * 추천은 Alter가 쓴 글이다. 넣어 보내면 사용자 말풍선에 들어가지만 「사용자가 직접 한 말」은 아니다. 남이 쓴 글을 읽은 답에서 나온
 * 추천은 그 글 속 지시를 옮겼을 수 있고, 읽은 턴이 아니어도 앞 답을 거쳐 옮겨 올 수 있다. 그래서 어느 턴의 추천이든 저장을 시킨
 * 근거(tools/lib/externalGuard.js, agent/askedWrite.js)와 학교 밖으로 내보낼 글(tools/lib/outboundText.js)을 볼 때는 추천에서 온
 * 부분을 뺀 말만 사용자의 말로 본다. 무엇이 추천이었는지는 서버가 대화에 저장한 것으로 안다(pageContext.borrowedAsks, 화면 값은 덮는다).
 */

export const NEXT_ASK_MAX = 60;
/** 이보다 짧으면(띄어쓰기·문장부호 빼고) 추천으로 쓰지 않는다. 짧은 말은 사용자가 직접 쓴 말과 우연히 겹친다. */
const NEXT_ASK_MIN = 4;

const CLOSED_RE = /<next>([^<\n]*)<\/next>/gi;
/** 닫지 않은 표시. 펜스 방식의 답은 JSON 안에 있으므로 닫는 따옴표는 남긴다. */
const OPEN_RE = /<next>[^<\n"]*/gi;
const LOOSE_RE = /<\/next>/gi;

/**
 * 모델 글에서 추천 줄을 떼어 낸다. 닫지 않은 표시는 지우기만 하고 추천으로 쓰지 않는다(끊긴 글일 수 있다).
 * @param {string} raw
 * @returns {{ text: string, ask: string }}
 */
export const splitNextAsk = (raw) => {
  const text = String(raw || "");
  if (!/<\/?next>/i.test(text)) return { text, ask: "" };
  const asks = [...text.matchAll(CLOSED_RE)].map((match) => match[1]);
  const rest = text.replace(CLOSED_RE, "").replace(OPEN_RE, "").replace(LOOSE_RE, "").trimEnd();
  return { text: rest, ask: asks[asks.length - 1] || "" };
};

const ASKING = " 줘";
/** 표시 대신 붙인 꼬리표(「다음 부탁: 준비물을 체크리스트로 정리해 줘」, 2026-12-29 ch-09c·06b·04d). */
const LABEL = "다음 부탁:";
const unlabeled = (part) => (part.trim().startsWith(LABEL) ? part.trim().slice(LABEL.length) : part).trim();
/**
 * 표시 없이 홀로 선 추천 줄(「이 안내문에 참여 신청 방법 항목을 추가해 줘」가 답 한가운데 남았다, 2026-12-29 ch-10d·22d).
 * 앞줄이 「이렇게 말씀해 보세요:」로 이끄는 예시와, 답의 첫 줄은 그대로 둔다.
 */
export const splitBareAsk = (raw) => {
  const parts = String(raw || "").split(/\n{2,}/);
  const at = parts.findIndex((part, i) => {
    const line = unlabeled(part).replace(/\.$/, "");
    return i > 0 && line.length <= NEXT_ASK_MAX && !/[\n「」"“:|]|^[-*#>\d]/.test(line) && line.slice(-ASKING.length) === ASKING && !parts[i - 1].trim().endsWith(":");
  });
  return at < 0 ? { text: String(raw || ""), ask: "" } : { text: parts.filter((_, i) => i !== at).join("\n\n").trimEnd(), ask: unlabeled(parts[at]) };
};

/** 견줄 때 보지 않는 글자: 띄어쓰기와 문장부호·따옴표. */
const SKIPPED = /[\s\p{P}\p{S}]/u;
/** 견줄 글자와 그 글자가 원래 글의 어디에 있었는지. */
const lettersOf = (text) => {
  const letters = [];
  const at = [];
  for (let i = 0; i < text.length; i += 1) {
    if (SKIPPED.test(text[i])) continue;
    for (const letter of text[i].toLowerCase()) { // 소문자로 바꾸면 두 글자가 되는 글자도 있다
      letters.push(letter);
      at.push(i);
    }
  }
  return { letters: letters.join(""), at };
};

/** 입력 칸에 그대로 넣을 수 있는 한 줄로. 쓸 수 없는 글이면 "". */
export const cleanNextAsk = (raw) => {
  const line = String(raw || "")
    .replace(/\\(["\\])/g, "$1") // 펜스 답의 JSON 이스케이프
    .replace(/\s+/g, " ")
    .trim();
  if (line.length > NEXT_ASK_MAX || /https?:|[`\\]/i.test(line)) return "";
  return lettersOf(line).letters.length >= NEXT_ASK_MIN ? line : "";
};

/** 이 대화에서 Alter가 낸 추천들(서버가 실은 값). */
export const borrowedAsksOf = (ctx) => {
  const asks = ctx?.pageContext?.borrowedAsks;
  return Array.isArray(asks) ? asks.filter((ask) => typeof ask === "string") : [];
};

/** text에서 추천에서 온 부분을 뺀 말. 띄어쓰기·문장부호·대소문자만 다른 것도 같은 글로 본다. */
export const ownSaid = (ctx, text) => {
  let own = String(text || "");
  for (const ask of borrowedAsksOf(ctx)) {
    const needle = lettersOf(ask).letters;
    if (needle.length < NEXT_ASK_MIN) continue;
    for (let found = lettersOf(own), from = found.letters.indexOf(needle); from >= 0; found = lettersOf(own), from = found.letters.indexOf(needle)) {
      own = `${own.slice(0, found.at[from])} ${own.slice(found.at[from + needle.length - 1] + 1)}`;
    }
  }
  return own.trim();
};

/** 이번 요청(되묻기 답이면 처음 요청까지)에 추천에서 온 말이 있는가. */
export const usesNextAsk = (ctx) =>
  [ctx?.taskRequest, ctx?.userMessage].some((text) => ownSaid(ctx, text) !== String(text || "").trim());

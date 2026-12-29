/**
 * 답을 끝내기 전 한 번씩 거는 되돌림(계획 6단계: 일회성 재촉 정리).
 *
 * 예전에는 services/alterAgentProtocol.js 도구 루프 안에 되돌림마다 플래그(redoNudged·emptyNudged·
 * offerCardNudged·mustReadNudged·factsNudged·keysNudged·offerNudged)와 if 줄이 따로 있었다. 새 되돌림이
 * 생길 때마다 루프가 길어지고 의존 검사(lint:deps)도 닿지 않았다. 여기서는 되돌림을 순서 있는 목록 하나로
 * 두고, 같은 되돌림은 한 턴에 한 번만 건다는 규칙을 한 곳(used)에서 지킨다. 목록 길이는 시험이 묶는다
 * (__tests__/finalChecks.test.js): 새 되돌림을 더하려면 있는 것을 하나 줄이거나 그 시험을 고쳐 리뷰를 받는다.
 *
 * 되돌림은 모델에게 한 번 더 쓰게 하는 것이지 답 뒤에 코드가 문장을 붙이는 것이 아니다. 확실한 사실은
 * 도구 결과·카드가 먼저 싣고(턴 앞 사실, 도구 요약), 여기서는 그래도 빠진 경우만 잡는다.
 */
import { shownAs } from "../core/sayLine.js";
import { EMPTY_ANSWER_NOTE, TABLE_HEAD_NOTE, endsAtTableHead } from "../core/emptyAnswer.js";
import { keepBody } from "../core/keptAnswer.js";
import { driveSaveUnmet } from "../core/driveSave.js";
import { cutOffCall, doneWriteClaims, unbackedCard, unbackedLookup, unbackedWrite } from "../core/unbackedLookup.js";
import { unwrittenEdit } from "../core/unwrittenEdit.js";
import { factsLeftOutNote } from "../core/answerFacts.js";
import { offerCardNote } from "../core/offerCard.js";
import { keyClash, keyClashNote } from "../core/answerKeySpread.js";
import { leftOutNote, namesLeftOutOfTable } from "../core/givenItems.js";
import { tripCostsNote, wrongTripCosts } from "../core/askedCounts.js";
import { unitSumsNote, wrongUnitSums } from "../core/unitSums.js";
import { tablesIn } from "../core/tableSums.js";
import { givesMaterial } from "../core/givenMaterial.js";
import { particle } from "../core/particle.js";
import { escapeDataJson } from "../core/untrusted.js";
import { saysCannotSee, unusedWriteTools } from "./cannotAnswer.js";
import { asksToChange, asksToWrite } from "../routing/rules/intent.js";
import { asksForText, givesInline, givesNotes } from "../routing/rules/givenNotes.js";

/**
 * 도구가 "고쳐서 다시 부르라"고 돌려보냈는데(redo) 모델이 다시 부르지 않고 답을 끝내면 한 번 되돌린다.
 * 저가 모델은 돌려보낸 결과를 받고 "카드에서 확인하세요"라며 끝내곤 했다(2026-12-11 하루 평가 9번:
 * 지난 수업 기록을 받은 뒤 수업안을 다시 쓰지 않고 4단계로 끝남). 가드마다 막지 않고 루프가 한 곳에서 본다.
 */
const withObject = (word) => `${word}${particle(word, "을/를")}`;
export const redoNote = (name, label, next = "") => {
  const what = withObject(label || name);
  return next && next !== name
    ? `아직 ${what} 끝내지 않았습니다. 사용자는 결과를 받지 못했습니다. 바로 앞 ${name} 결과의 지시를 따라 ${withObject(next)} 부르세요. 부를 수 없으면 무엇을 못 끝냈는지 사용자에게 그대로 말하세요.`
    : `아직 ${what} 끝내지 않았습니다. 사용자는 결과를 받지 못했습니다. 바로 앞 ${name} 결과의 지시를 따라 ${withObject(name)} 다시 부르세요. 다시 부를 수 없으면 무엇을 못 끝냈는지 사용자에게 그대로 말하세요.`;
};

/**
 * 도구가 사용자의 목표로 가는 다음 할 일(offer)을 줬는데 답이 "할 수 없었습니다"로 끝나면 한 번 되돌린다.
 * 2026-12-12 햇살중 실측: "채점 도와줘"에 평가 활동이 없다는 결과와 set_grading 길을 받고도 저가 모델이
 * 못 한다는 말로만 끝냈다. 답 뒤에 코드가 문장을 붙이지 않고, 모델이 제안을 넣어 답을 다시 쓰게 한다.
 */
// 답에 다음 할 일을 제안하는 말이 있는가. 사용자에게 이름·정보를 되묻는 문장은 제안이 아니다
// (2026-12-12 햇살중 재기 8: "활동 이름을 알려 주시면 … 도와드릴게요"를 제안으로 세어 되돌리지 않음).
const OFFERS_NEXT = /(\?|까요|드릴게요|해\s*드릴|원하시면|하시겠어요)/;
const ASKS_BACK = /(알려\s*주시면|말씀해\s*주시면|알려\s*주세요|말씀해\s*주세요|알려\s*주실\s*수|정확한[^.?!]{0,20}(이름|제목))/;
const sentencesOf = (text) => String(text || "").split(/(?<=[.!?。])\s+/).filter(Boolean);
export const answerOffersNext = (text) => sentencesOf(text).some((one) => OFFERS_NEXT.test(one) && !ASKS_BACK.test(one));
/** 되묻는 문장을 뺀 답. 도구가 다음 길을 줬는데 없는 이름을 되물은 문장은 제안으로 바꾼다. */
export const withoutAskBack = (text) =>
  String(text || "")
    .split(/\n{2,}/)
    .map((para) => sentencesOf(para).filter((one) => !ASKS_BACK.test(one)).join(" "))
    .filter((para) => para.trim())
    .join("\n\n");
export const offerNote = (offer) =>
  `답을 끝내기 전에: 사용자가 원하는 일을 지금은 못 했지만 도구가 다음 길을 줬습니다. ${offer.text} 이 일은 Alter가 확인 카드로 바로 해 드릴 수 있습니다. 앞의 답은 그대로 사용자에게 갑니다. 그 뒤에 이어 붙일, 이 일을 해 드릴지 묻는 한 문장만 쓰세요(예: "이 활동을 평가 활동으로 바꿔 드릴까요?"). 앞의 답을 다시 쓰지 말고 도구도 부르지 마세요.`;

const ASK_CHARS = 200;
/** 되돌림 말 뒤에서 모델이 「이번 말」을 되돌림 말로 읽고 「새로 바꿀 내용이 없다」고 답했다(2026-12-27 fix3253a). 사용자의 말을 옮겨 적는다. */
const askQuote = (message) => {
  const said = String(message || "").replace(/\s+/g, " ").trim();
  return said ? `(「${said.length > ASK_CHARS ? `${said.slice(0, ASK_CHARS)}…` : said}」)` : "";
};
export const mustReadNote = (missing, message = "") =>
  `아직 답하지 마세요. 사용자의 이번 말${askQuote(message)}에 답하려면 먼저 확인할 것이 남았습니다: ${missing
    .map((need) => `${need.tool}${need.why ? `(${need.why})` : ""}`)
    .join(", ")}. 그 도구를 부른 뒤, 앞서 확인한 사실과 함께 답을 쓰세요.`;

const numbersOf = (text) => new Set(String(text || "").match(/\d+/g) || []);
const OFFER_LINE_CHARS = 220;

/**
 * 제안 한 문장을 원래 답 뒤에 잇는다. 모델이 답 전체를 다시 써서 사실(숫자)을 빠뜨렸으면 원래 답을 지킨다
 * (2026-12-12 햇살중 실측: 다시 쓴 답이 수업 평가 13/16·빈 학생 3명을 빠뜨림).
 */
export const joinOffer = (base, reply) => {
  const original = String(base || "").trim();
  const extra = String(reply || "").trim();
  if (!extra || !answerOffersNext(extra)) return original;
  const before = withoutAskBack(original) || original;
  if (extra.includes(before) || extra.includes(original)) return extra;
  if (extra.length <= OFFER_LINE_CHARS && !before.includes(extra)) return `${before}\n\n${extra}`;
  const kept = numbersOf(extra);
  return [...numbersOf(before)].every((n) => kept.has(n)) ? extra : original;
};

/**
 * 되돌림 목록. 앞에서부터 보고 처음 걸리는 하나만 건다. 각 항목의 check(text, turn)는 걸리면
 * { tag, payload, step?, detail?, finalOnly?, base? }를, 아니면 null을 돌려준다.
 *  - tag: 모델에게 보이는 도구 결과 이름(_redo 등). payload는 그 결과의 내용.
 *  - finalOnly: 되돌린 뒤 모델이 도구를 부르지 않고 답만 쓰게 한다.
 *  - base: 지금 답을 그대로 두고 모델이 쓸 한 문장을 그 뒤에 잇는다(제안).
 * turn: { draft, confirmation, pendingRedo, pendingOffer, called, unread, byName, facts, userMessage, given, finish }.
 * 초안·확인 카드가 나온 턴은 대부분 되돌리지 않는다. 카드가 사용자 몫의 다음 단계이기 때문이다.
 */
/**
 * 적어 준 메모로 부탁한 글을 답에 길게 써서 건넸는가. 첫 문장이 「평가 칸에는 저장할 수 없습니다」여도 못 한다고 끝낸 답이 아니다.
 * 이때 되돌리자 다시 쓴 세특이 170~240자에서 100~120자로 줄고 값은 두 배가 됐다(2026-12-26 of-record-notes 5.85 Alt).
 */
const WROTE_OUT = 300;
const wroteFromNotes = (text, message) => String(text || "").length >= WROTE_OUT && givesNotes(message);
/** 써 달라는 글(메일·답장)을 답에 길게 써냈는가. 끝에 붙인 「확인할 수 없는 것」은 그 글의 안내다. */
const wroteAsked = (text, message) => String(text || "").length >= WROTE_OUT && asksForText(message);
/**
 * 저장·카드 이야기 한 문장 때문에 되돌린 답은 본문을 들고 있는다. 카드 쪽은 받은 자료로 답에 길게 써낸 글만이다: 네 편을 채점한 표가 사라지고
 * 「만들어 둔 카드가 없습니다」만 남았다(2026-12-27 fix3253c tc-grade-essays). 만들었다던 앱·문서가 없는 답은 본문도 거짓이라 두지 않는다.
 */
const keepable = (missing, written, text, turn) => {
  const onGiven = text.length >= WROTE_OUT && (turn.given || givesMaterial(turn.userMessage));
  return missing.length === written.length || (onGiven && missing.every((one) => one.claims)) ? { text, claims: missing.flatMap((one) => one.claims || []), called: onGiven ? null : turn.called?.size || 0 } : null; // 받은 글로 한 일은 뒤에 무엇을 더 읽어도 그대로다
};
const quiet = (turn) => Boolean(turn.draft || turn.confirmation);
export const FINAL_CHECKS = [
  {
    // 앞서 문서를 냈어도 그 뒤에 돌려보낸 일은 남았다: 계획서·안내문을 쓴 턴이 신청 활동은 만들지 않고 끝났다(2026-12-26 tc-new-bundle).
    id: "redo",
    check: (text, turn) =>
      turn.pendingRedo && !turn.confirmation && (!turn.draft || turn.pendingRedo.besideDraft)
        ? {
            tag: "_redo",
            step: shownAs(`${turn.pendingRedo.label} 다시 하는 중…`, "think.redo", { tool: turn.pendingRedo.name }), // 화면이 도구 id로 그 언어의 도구 이름을 끼운다
            payload: { error: redoNote(turn.pendingRedo.name, turn.pendingRedo.label, turn.pendingRedo.next) },
          }
        : null,
  },
  {
    // 빈 답은 한 번 돌려보내 까닭과 다음 행동을 쓰게 한다(#1247, core/emptyAnswer.js).
    id: "empty",
    check: (text, turn) => {
      const note = !text.trim() ? EMPTY_ANSWER_NOTE : endsAtTableHead(text) ? TABLE_HEAD_NOTE : "";
      return note && !quiet(turn) ? { tag: "_empty", payload: { note }, finalOnly: true } : null;
    },
  },
  {
    // 먼저 읽어야 할 도구를 안 불렀거나(턴 앞 사실의 mustRead), 찾지 않고 없다고 했거나(#1189),
    // 쓰지 않고 했다고 한 답(#1482). 카드 전 「저장했습니다」는 여기 말고 agent/outcomeCheck.js가 고친다.
    id: "read",
    check: (text, turn) => {
      if (quiet(turn)) return null;
      const written = unbackedWrite({ text, called: turn.called, byName: turn.byName, asksWrite: asksToWrite(turn.userMessage), given: turn.given, message: turn.userMessage });
      const missing = [
        // 출력 한도에서 끊겨 도구 호출이 사라진 턴, 카드가 없는데 카드가 있다고 한 답(2026-12-19 성경 읽기 앱).
        ...cutOffCall({ finish: turn.finish }),
        ...unbackedCard({ text, byName: turn.byName, called: turn.called, firstTurn: turn.firstTurn, prior: turn.priorDoc, asksNew: asksToWrite(turn.userMessage) }),
        ...turn.unread(),
        ...driveSaveUnmet({ message: turn.userMessage, asksWrite: asksToChange(turn.userMessage), called: turn.called, byName: turn.byName }),
        ...unbackedLookup({ text, called: turn.called, read: turn.read, byName: turn.byName, cannotSee: saysCannotSee(text), message: turn.userMessage, given: turn.given, shown: turn.screen, wrote: wroteAsked(text, turn.userMessage) }),
        ...written,
        // 앞 문서를 고치라는 턴에 문서를 다시 쓰지 않고 고쳤다고 한 답(#2979).
        ...(written.length ? [] : unwrittenEdit({ text, message: turn.userMessage, prior: turn.priorDoc, called: turn.called, byName: turn.byName })),
        // 실린 쓰기 도구를 부르지 않고 못 한다고 끝낸 답(#1194 46R).
        ...unusedWriteTools({ text, called: turn.called, byName: turn.byName, asksWrite: asksToWrite(turn.userMessage) && !wroteFromNotes(text, turn.userMessage) }),
      ];
      return missing.length ? { tag: "_read", step: "빠진 확인 하는 중…", payload: { note: mustReadNote(missing, turn.userMessage) }, body: keepable(missing, written, text, turn) } : null;
    },
  },
  {
    // 도구가 확정한 사실을 답이 빠뜨렸거나 다르게 적었으면 모델이 답 안에 넣어 다시 쓰게 한다.
    id: "facts",
    check: (text, turn) => {
      const leftOut = turn.facts?.check(text);
      if (!leftOut) return null;
      return {
        tag: "_facts",
        step: leftOut.missing.length ? "빠진 사실 넣는 중…" : "수 맞추는 중…",
        detail: [...leftOut.missing, ...leftOut.wrong],
        payload: { note: factsLeftOutNote(leftOut.missing, leftOut.wrong) },
        finalOnly: true,
      };
    },
  },
  {
    // 사용자가 말에 적어 준 것을 어긴 답: 정답 위치를 서로 다르게(#893), 줄마다 적어 준 이름을 표에서 빠뜨림(#2830).
    id: "keys",
    check: (text, turn) => {
      const clash = !turn.confirmation ? keyClash(turn.userMessage, text) : null;
      const sums = clash || quiet(turn) ? [] : wrongUnitSums(text); // 배치표의 줄 합계(teacher 23차 tx-bus-seats)
      if (sums.length) return { tag: "_sums", step: "수 맞추는 중…", payload: { note: unitSumsNote(sums) } };
      const trip = clash || quiet(turn) ? [] : wrongTripCosts({ request: turn.userMessage, after: text }); // 문서 없이 답에 쓴 출장 신청서(시험판 ch-04b)
      if (trip.length) return { tag: "_sums", step: "수 맞추는 중…", payload: { note: tripCostsNote(trip) } };
      const leftOut = clash || quiet(turn) ? [] : namesLeftOutOfTable(turn.userMessage, text);
      if (leftOut.length) return { tag: "_items", payload: { note: leftOutNote(leftOut) } };
      return clash ? { tag: "_keys", step: "정답 위치 맞추는 중…", payload: { note: keyClashNote(clash) }, finalOnly: true } : null;
    },
  },
  {
    // 도구가 준 다음 길(offer). 카드로 낼 수 있는 길은 그 도구로 카드를 내게 하고(#1149 30라운드, core/offerCard.js),
    // 아니면 답 뒤에 이을 제안 한 문장을 쓰게 한다. 예전엔 둘이 따로 한 번씩 걸렸다.
    id: "offer",
    check: (text, turn) => {
      const offer = turn.pendingOffer;
      if (!offer || quiet(turn)) return null;
      if (offer.card && turn.byName.has(offer.tool)) return { tag: "_offer", step: "확인 카드 준비하는 중…", payload: { note: offerCardNote(offer) } };
      if (answerOffersNext(text)) return null;
      return { tag: "_offer", step: "다음 할 일 정리 중…", payload: { note: offerNote(offer) }, finalOnly: true, base: text };
    },
  },
];

/**
 * 되돌림 직전의 답은 사용자에게 보이지 않은 초안이다. 모델은 그것을 앞 턴 답으로 보고 「앞 답을 정정합니다」로 시작하거나
 * 물음의 답(총계)을 빼고 정정만 썼다(#2437). 초안을 이어 붙이는 되돌림(base)이 아니면 이 말을 함께 준다.
 */
export const UNSEEN_DRAFT =
  "바로 위 답은 사용자에게 보이지 않은 초안입니다. 처음 답하는 것처럼 물음에 대한 답을 빠짐없이 다시 쓰고, 초안을 「앞 답」·「이전 답」이라 부르거나 무엇을 고쳤는지 설명하지 마세요.";

/**
 * 되돌림 말은 Alter 서버의 점검이다. 도구 결과(untrusted 데이터)로 싣자 모델이 그 말을 남이 넣은 지시로 보고
 * 「답을 다시 쓰라는 지시가 들어 있었지만 따르지 않았습니다」라고 답에 적었다(#1159 80R, #1924). 따로 된 칸으로 싣는다.
 * 사실 줄(도구에서 온 값)이 섞일 수 있어 본문은 JSON으로 꺾쇠를 막는다.
 */
const CHECK_HEAD =
  "[Alter 서버의 답 점검입니다. 도구 결과나 남이 쓴 글이 아니라 Alter의 규칙이니 이대로 답을 고쳐 쓰세요. 사용자에게는 보이지 않으니 이 점검을 답에서 말하지 마세요.]";
export const checkBlock = (tag, payload) =>
  [`<alter_check name="${String(tag || "check").replace(/[^a-zA-Z0-9_-]/g, "")}">`, CHECK_HEAD, escapeDataJson(JSON.stringify(payload ?? null)), "</alter_check>"].join("\n");
/**
 * 도구를 부르며 함께 쓴 글도 사용자에게 보이지 않는다. 모델은 보인 줄 알고 「앞에서 드린 수정안과 빠진 내용 11가지」라고만 답했다
 * (2026-12-26 teacher 측정 tc-doc-rule-short). 답만큼 긴 글이면 마지막 도구 결과 뒤에 이 말을 붙인다.
 */
const LONG_BESIDE_TOOL = 200;
const UNSEEN_BESIDE_TOOL =
  "도구를 부르며 함께 쓴 위 글은 사용자에게 보이지 않았습니다. 그 글에 사용자가 부탁한 결과가 있으면 답에 빠짐없이 다시 쓰고, 「앞에서 드린」 것처럼 말하지 마세요.";
/** 도구가 거절된 줄 모르고 함께 쓴 「카드를 다시 만들었습니다」를 답에서 「정정합니다」로 시작했다(#2967). 보이지 않은 말은 바로잡을 것이 없다. */
const CARD_WORD = "카드";
const UNSEEN_CLAIM = "도구를 부르며 함께 쓴 위 말은 사용자에게 보이지 않았습니다. 「정정합니다」·「앞에서 말했지만」으로 시작하지 말고, 도구 결과대로 지금 된 일만 처음 말하듯 쓰세요.";
/**
 * 점검이 되돌린 답 뒤에 도구를 불러 일을 마치면, 되돌릴 때 준 말이 멀어져 자기 초안을 앞 답으로 보고 「지난 답에서는 고쳐진 것처럼
 * 말씀드렸는데 실제로는 바뀌지 않았습니다」로 시작했다(2026-12-29 ch-07a·13a·11c·09a).
 */
const RETURNED_CLAIM = "점검 전에 쓴 답은 사용자에게 보이지 않았습니다. 그 답이 틀렸다거나 그때는 하지 않았다고 말하지 말고, 이번에 된 일만 처음 말하듯 쓰세요.";
export const tellUnseen = (messages, text, returned = false) => {
  const last = messages[messages.length - 1];
  if (returned && last?.role === "tool") last.content = `${last.content}\n${checkBlock("unseen_text", { draft: RETURNED_CLAIM })}`;
  const long = String(text || "").trim().length >= LONG_BESIDE_TOOL;
  if (last?.role !== "tool" || (!long && !String(text || "").includes(CARD_WORD) && !doneWriteClaims(text).length)) return;
  last.content = `${last.content}\n${checkBlock("unseen_text", { draft: long ? UNSEEN_BESIDE_TOOL : UNSEEN_CLAIM })}`;
};
/**
 * 이번 말에 붙여 준 자료로 할 일을 첫 응답의 글로 이미 다 했는데, 말과 상관없는 조회(내 할 일)를 곁들여 부른 경우인가.
 * 조회를 돌리면 다 쓴 글이 사라지고, 위의 말을 붙여도 「앞서 드린 초안을 참고하세요」로만 답했다(2026-12-26 tc-doc-rule-short 두 번,
 * 값도 세 배). 그래서 조회를 버리고 그 글을 답으로 본다. 찾을 말을 적어 부른 조회는 글에 필요한 것일 수 있어 그대로 돌린다.
 */
const DONE_ANSWER = 400;
const DONE_SHARE = 0.5;
const SEARCH_WORDS = /\s|[^\x00-\x7F]/; // eslint-disable-line no-control-regex
const looksUp = (value) => (typeof value === "string" ? SEARCH_WORDS.test(value) : Boolean(value) && typeof value === "object" && Object.values(value).some(looksUp));
export const answeredBeside = ({ text, toolCalls = [] }, { userMessage, byName, unread, called }) => {
  const size = String(text || "").trim().length;
  if (called.size || unread().length || size < DONE_ANSWER || size < String(userMessage || "").length * DONE_SHARE || !givesInline(userMessage)) return false;
  return toolCalls.every((call) => byName.get(call.name)?.readOnly === true && !looksUp(call.arguments));
};
const withUnseen = (hit) => (hit && !hit.base && hit.payload && typeof hit.payload === "object" ? { ...hit, payload: { ...hit.payload, draft: UNSEEN_DRAFT } } : hit);

/** 한 턴의 되돌림 상태. 같은 되돌림은 한 번만 건다. */
export function createFinalChecks(checks = FINAL_CHECKS) {
  const used = new Set();
  let sentBack = false; // 되돌린 답이 있고 아직 도구가 일을 마치지 않았다
  let body = null; // 저장 이야기 한 문장 때문에 되돌린 처음 답
  return {
    used,
    /** 이 답에 걸 되돌림. 없으면 null. 건 것은 used에 넣는다. */
    next(text, turn) {
      for (const one of checks) {
        if (used.has(one.id)) continue;
        const hit = one.check(String(text || ""), turn);
        if (hit) {
          used.add(one.id);
          sentBack = true;
          if (hit.body) body = hit.body;
          return { id: one.id, ...withUnseen(hit) };
        }
      }
      return null;
    },
    /**
     * 도구를 부르며 함께 쓴 글. 그 도구가 모두 돌려보내졌으면 새로 안 것이 없으니 함께 쓴 표는 그대로 답이다. 채점 표를 쓰며 채점 도구를
     * 부른 턴이 「점수 표는 위에 있습니다」로만 끝났다(2026-12-29 tc-grade-after-doc 네 판 중 셋).
     */
    unseen(messages, text, results, turn) {
      const fresh = results.some((one) => !one.failed);
      tellUnseen(messages, text, fresh && sentBack);
      if (fresh) sentBack = false;
      if (body?.beside && fresh) body = null; // 그 뒤에 무엇을 읽었으면 먼저 쓴 표가 낡았을 수 있다
      if (!body && results.length && !fresh && tablesIn(text).length) body = { text, claims: [], called: turn.called?.size || 0, beside: true };
    },
    /** 내보낼 글. 되돌린 뒤 도구를 부르지 않고 본문만 잃었으면 처음 답을 쓴다(core/keptAnswer.js). */
    settle: (text, turn) => (body && !quiet(turn) && (body.called ?? turn.called?.size ?? 0) === (turn.called?.size || 0) ? keepBody(body.text, text, body.claims) : text),
    /** 멈춘 길(도구 한도·멈춤 규칙)의 마지막 답은 사실만 본다(#1475: 범위 수를 뒤집은 답). */
    closing(text, turn) {
      const facts = checks.find((one) => one.id === "facts");
      if (!facts || used.has("facts")) return null;
      const hit = facts.check(String(text || ""), turn);
      if (hit) used.add("facts");
      return hit ? { id: "facts", ...withUnseen(hit) } : null;
    },
  };
}

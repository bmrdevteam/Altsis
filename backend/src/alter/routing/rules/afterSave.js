/**
 * 저장 뒤 단계를 가르는 말 규칙. No domain imports.
 *
 * 1) 요청이 저장한 것을 다시 보여 달라고 하는가.
 * "글을 만들고 … 만든 글을 다시 찾아 제목과 본문을 보여줘", "셋째 줄을 추가하고 수정된 본문 전체를 보여줘"(#787).
 * 확인 카드를 누르면 턴이 끝나므로, 이 단계는 저장한 도구가 다시 읽은 값으로 결과에 함께 싣는다(writeConfirm).
 * "저장하기 전에 확인을 받아줘"처럼 확인 카드를 달라는 말은 보여 달라는 말이 아니다.
 * "수정된 본문을 그대로 보여주고, 그다음 공개로 바꿔 줘"처럼 뒤에 할 일이 이어지는 「보여주고」도 보여 달라는 말이다(#1176).
 */

const SHOW = /(보여\s*(줘|주세요|달라|줄래|주고|준\s*(?:뒤|후|다음))|다시\s*(찾아|읽어|열어)|알려\s*(줘|주세요)|어떻게\s*(됐|되었)는지|확인해\s*(줘|주세요))/;

export const asksToSeeSaved = (request = "") => SHOW.test(String(request || ""));

/**
 * 2) 남은 일 한 줄이 하라는 일(지우기·고치기·옮기기·공개·보여 주기). 남은 일은 모델이 쓰기 인자 next_steps로 적는다
 * (tools/lib/afterSaveSteps.js). 전에는 사용자 말에서 「추가하고 …」「저장되면 …」 구절을 정규식으로 뽑았지만(#866 3차, #1122)
 * 계획 3단계에서 지웠다. 여기 남은 판정은 모델이 적은 한 줄(quote)을 사용자 말과 대조할 때만 쓴다.
 */

/** 만든 것을 고치는 말과 지우는 말. */
const CHANGE = /(옮겨|옮기|이동|바꿔|바꾸|변경|수정|고쳐|고치|미뤄|미루|당겨|당기|늘려|줄여)/;
const REMOVE = /(지워|지우|삭제)/;
/**
 * 고치는 말 가운데 다른 곳으로 옮기라는 말. 새 말 규칙이 아니라 CHANGE가 맞힌 낱말을 나눈 것이다.
 * 일정에서는 날짜 옮기기(고치기)이고, 보드 글에서는 다른 보드로 옮기기다(#1221).
 */
const MOVE_WORDS = new Set(["옮겨", "옮기", "이동"]);
const movesTo = (text) => MOVE_WORDS.has(CHANGE.exec(text)?.[1] || "");
/**
 * 저장 뒤 공개하라는 말("공개로 바꿔 줘"). 비공개·나중에·공개하지 말라는 말은 아니다.
 * 「비공개 보드 만들고 … 공개로 바꿔 줘」처럼 비공개와 공개가 함께 있으면 공개다(#1927): 「비공개」는 그 「공개」만 빼고 말 전체를 빼지 않는다.
 */
const PUBLISH = /^(?!.*(?:나중|이따)).*(?<!비)공개(?!\s*(?:하지|말|안|않))/;

/**
 * 구절이 하라는 일: "remove" | "change" | "move" | "publish" | "show"의 집합. 지우기가 고치기보다 앞선다(도구 쪽 순서).
 * show는 고치거나 지우지 않고 다시 읽어 보여 달라는 말이다("게시글 수를 다시 읽어서 알려 줘").
 */
export const afterSaveActions = (clause = "") => {
  const text = String(clause || "");
  return {
    remove: REMOVE.test(text),
    change: CHANGE.test(text),
    move: movesTo(text),
    publish: PUBLISH.test(text),
    show: showsOnly(text),
  };
};

/**
 * 3) 남은 단계 하나가 보여 주기만 시키는가(#1176 #1177). "복사본의 제목을 보여줘", "수정된 본문을 그대로 보여주고".
 * 이런 단계는 저장이 아니라 읽기다. 모델이 그 단계에 쓰기 도구(manage_form)를 적어도 읽기로 보고,
 * 저장한 도구가 다시 읽은 값을 카드 결과에 실었으면 그 자리에서 끝난 단계로 적는다(core/stepPlan.js).
 * 고치는 말이 "수정된·변경한·공개된"처럼 뒤 낱말을 꾸미기만 하면 시키는 말이 아니다(새 정규식 없이 글자로 본다).
 */
const MODIFIER_ENDS = ["된", "한", "던", "될", "할"];
const asks = (rule, text) => {
  const all = new RegExp(rule.source, rule.flags.includes("g") ? rule.flags : `${rule.flags}g`);
  for (let hit = all.exec(text); hit; hit = all.exec(text)) {
    if (!MODIFIER_ENDS.includes(text.charAt(hit.index + hit[0].length))) return true;
    if (!hit[0].length) all.lastIndex += 1;
  }
  return false;
};

export const showsOnly = (quote = "") => {
  const text = String(quote || "");
  return asksToSeeSaved(text) && !asks(CHANGE, text) && !asks(REMOVE, text) && !asks(PUBLISH, text);
};

/**
 * 4) 남은 단계의 목적이 시키는 일이 사용자 말(quote)에도 있는가(#1365). 모델이 「비공개 글로 …」를 quote로 삼아
 * 「만든 글 공개하기」 단계를 적자, 공개하라는 말이 없는데도 카드를 누른 뒤 공개 단계가 이어졌다.
 * 되돌리기 어렵거나 남에게 보이는 일(공개·지우기·옮기기)만 본다. 새 말 규칙 없이 위 판정을 두 번 쓴다.
 */
export const quoteCarries = ({ purpose, quote } = {}) => {
  const wants = afterSaveActions(purpose);
  const said = afterSaveActions(quote);
  return !["publish", "remove", "move"].some((action) => wants[action] && !said[action]);
};

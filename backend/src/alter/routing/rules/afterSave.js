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
 * 2) 저장 뒤 할 일(#866 3차, #1122). "12/31에 일정 추가하고, 저장되면 제목을 바꿔 줘"의 "제목을 바꿔 줘".
 * 전에는 tools/lib/afterSaveSteps.js에 있었다(#870 정리 밖에서 새로 생긴 말 판정). 말 판정은 여기에만 두고,
 * 도구 파일은 판정 결과(action)를 도구 이름으로 바꾸기만 한다. 모델 라우터가 steps를 맡으면 이 한 곳을 바꾼다.
 */

/** "저장되면", "추가가 끝나면", "만든 뒤에", "그다음", "이어서" 같은 순서 말. 이 뒤가 저장 뒤 할 일이다. */
const AFTER_CUE =
  /(?:저장|추가|등록|생성|삭제|복사|복제)(?:이|가)?\s*(?:되면|끝나면|된\s*(?:뒤|후|다음)에?|하고\s*나(?:면|서)|한\s*(?:뒤|후|다음)에?)|만들어지면|만들고\s*나(?:면|서)|(?:만든|지운)\s*(?:뒤|후|다음)에?|그\s*다음에?|그러고\s*나서|그\s*뒤에?|이어서/;
/**
 * 순서 말 없이 "추가하고 30일로 옮겨 줘"·"글을 쓰고 공개로 바꿔 줘"처럼 만들기 뒤에 바로 잇는 말.
 * 지우기 뒤도 같다: "그 글을 삭제하고, 보드 게시글 수를 다시 읽어서 알려 줘"(#787 4R).
 * 복사 뒤도 같다: "…로 복사하고, 복사본의 1번과 2번 문항 순서를 바꿔 줘"(#1423 31R).
 * "…로 복사하면서, 복사본의 문항 순서를 바꿔 줘"의 「하면서」도 같은 잇는 말이다(#1474: 새 대화 첫 요청에서 모델이
 * 남은 단계를 적지 않자 코드도 구절을 못 찾아 복사만 하고 끝났다).
 */
const AND_THEN = /(?:추가|등록|생성|만들|넣|쓰|작성|올리|삭제|지우|복사|복제)(?:어|해|하)?(?:고|면서)\s*[,，]?\s*/;

/** 만든 것을 고치는 말과 지우는 말. */
const CHANGE = /(옮겨|옮기|이동|바꿔|바꾸|변경|수정|고쳐|고치|미뤄|미루|당겨|당기|늘려|줄여)/;
const REMOVE = /(지워|지우|삭제)/;
/**
 * 고치는 말 가운데 다른 곳으로 옮기라는 말. 새 말 규칙이 아니라 CHANGE가 맞힌 낱말을 나눈 것이다.
 * 일정에서는 날짜 옮기기(고치기)이고, 보드 글에서는 다른 보드로 옮기기다(#1221).
 */
const MOVE_WORDS = new Set(["옮겨", "옮기", "이동"]);
const movesTo = (text) => MOVE_WORDS.has(CHANGE.exec(text)?.[1] || "");
/** 저장 뒤 공개하라는 말("공개로 바꿔 줘"). 비공개·나중에·공개하지 말라는 말은 아니다. */
const PUBLISH = /^(?!.*(?:비공개|나중|이따|공개\s*(?:하지|말|안|않))).*(?<!비)공개/;

const oneLine = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

/** 사용자 말에서 저장 뒤 할 일 구절. 없으면 "". 문장 끝에서 자르고 80자를 넘으면 쓰지 않는다. */
export const afterSaveClause = (own = "") => {
  const text = String(own || "");
  const cue = AFTER_CUE.exec(text) || AND_THEN.exec(text);
  if (!cue) return "";
  const rest = text.slice(cue.index + cue[0].length).replace(/^[\s,，.]+/, "");
  const clause = oneLine(rest.split(/[.!?\n。]/)[0]);
  return clause.length >= 2 && clause.length <= 80 ? clause : "";
};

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

/** 사용자 말 하나의 저장 뒤 할 일: { clause, actions }. 구절이 없으면 null. routeTurn이 flags.afterSave로 싣는다. */
export const afterSaveRequest = (own = "") => {
  const clause = afterSaveClause(own);
  return clause ? { clause, actions: afterSaveActions(clause) } : null;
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

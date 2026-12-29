/**
 * 남은 단계를 이어 하는 턴의 쓰기 지킴(#1176 #1177). 이어 하는 턴은 계획의 한 단계만 한다.
 * - 보여 주기(읽기) 단계에서는 저장 도구를 부르지 않는다. #1177에서 「복사본 제목 보여주기」 단계가 복사를 다시 해 같은 이름 오류가 났다.
 * - 계획을 건 카드가 이미 한 저장과 같은 저장이면 카드를 다시 내지 않고, 그 단계는 이미 된 것으로 적는다.
 *   #1176 재검증에서 「확인 카드에서 본문 수정 저장」 단계가 이어 한 턴에 다시 돌아 성공한 수정을 실패라고 답했다.
 * - 대상이 벌써 그 상태면(도구가 same을 돌려줌: 이미 공개된 글, 이미 만든 사본) 그 단계도 이미 된 것이다.
 * 표시는 서버가 만든 writeTurn에만 있다(core/stepResume.js serverWriteTurn). 도메인을 import하지 않는다.
 */

const resuming = (ctx) => !!ctx?.writeTurn?.planRef;

/** 키 순서와 상관없이 같은 값인지. 카드에 저장된 입력과 이번 입력을 견준다. */
const stable = (value) => {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
};

/** 보여 주기 단계에서 저장 도구를 부르면 카드를 만들지 않고 돌려보낸다. */
export const readStepRefusal = (ctx) =>
  resuming(ctx) && ctx.writeTurn.stepKind === "read"
    ? {
        summary:
          "이 단계는 보여 주기(읽기)입니다. 저장은 앞 확인 카드가 이미 했습니다. 저장 도구를 다시 부르지 말고, 앞 단계가 저장한 대상을 읽는 도구로 읽어 그대로 보여 주세요.",
        error: "READ_STEP",
        readOnly: true,
      }
    : null;

/** 대상이 이미 그 상태라 저장할 것이 없다는 도구의 답. 이어 하는 턴이면 그 단계는 이미 된 것이다. */
export const noteSame = (ctx, plan) => {
  if (plan?.same && resuming(ctx)) ctx.writeTurn.same = true;
};

const HOME_DONE = {
  summary: "이 단계의 저장은 앞 확인 카드가 이미 했습니다. 같은 저장을 다시 하지 않았습니다. 사용자에게 이미 된 일이라고 알리고, 다시 저장하지 마세요.",
  readOnly: true,
};

/** 계획을 건 카드가 그 도구로 한 저장 가운데 match에 맞는 것이 있으면 그 단계는 이미 된 것이다. */
export const madeByHome = (ctx, toolName, match) => {
  const home = ctx?.writeTurn?.homeItems;
  if (!resuming(ctx) || !Array.isArray(home)) return null;
  if (!home.some((one) => one.toolName === toolName && match(one.input || {}))) return null;
  ctx.writeTurn.same = true;
  return { ...HOME_DONE };
};

/** 계획을 건 카드가 같은 도구·같은 입력으로 이미 저장했으면 카드를 내지 않는다. */
export const coveredByHome = (ctx, item) => (item ? madeByHome(ctx, item.toolName, (input) => stable(input) === stable(item.input)) : null);

/**
 * 쓰기 카드 전에 돌려보낼 턴: 이어 하는 턴의 보여 주기 단계, 또는 계획기가 서로 맞지 않는 요청으로 본 턴(#2671).
 * 「…7로 바꿔 줘. 아무것도 바꾸지 마.」에 계획 카드는 안 떴지만 모델이 바로 확인 카드를 만들었다.
 */
export const turnRefusal = (ctx) =>
  readStepRefusal(ctx) ||
  (ctx?.planConflict
    ? { summary: "사용자가 같은 요청에서 바꾸라고도, 아무것도 바꾸지 말라고도 했습니다(서로 맞지 않는 요청). 확인 카드를 만들지 말고, 바꿀지 그대로 둘지 ask_user로 되물으세요.", error: "CONFLICTING_ASK", readOnly: true }
    : null);

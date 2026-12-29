/**
 * 저장 뒤 할 일은 쓰기 도구 인자로 먼저 받는다(계획 3단계, 2026-12-16).
 *
 * 전에는 카드를 낸 뒤 모델이 따로 defer_steps를 불러야 했고, 잊으면 사용자 말에서 「추가하고 …」「저장되면 …」을
 * 정규식으로 뽑아 도구 표로 단계를 지었다(#866 3차, #1122). 정규식은 늘 말이 모자랐고(리마인더 「만든 뒤에 목록 보여 줘」는
 * 표에 없어 단계 없이 끝남), 모델은 카드 전에 목록을 미리 읽었다.
 * 이제 모든 쓰기 도구의 모델용 인자에 next_steps 칸이 있다(defineTool이 붙임, 도구마다 고치지 않음). 첫 쓰기를 부를 때
 * 그 요청의 남은 일을 함께 적고, 카드가 만들어지면 서버가 core/stepPlan.js buildPlan으로 검증해 카드에 붙인다.
 * quote는 사용자 자신의 말 안에 있어야 하고, 쓰기 단계는 이어 갈 때 새 확인 카드를 받는다(자동 승인 없음).
 */

import { buildPlan, coverSteps, madeThisTurn, ownWords, planStatusLines, STEP_LIMIT } from "../../core/stepPlan.js";
import { keepFlags, stepsOf } from "./separateCards.js";
import { evaluateSkillAccess } from "../../policy/skillGate.js";
import { setPlan } from "../../skills/confirmationStore.js";
import { afterSaveActions, quoteCarries, showsOnly } from "../../routing/rules/afterSave.js";
import { quotedNames } from "../../core/quotedName.js";
import { openCardOf } from "../../core/openCard.js";

/** 쓰기 도구 인자에서 남은 일 칸의 이름. 도구 자신의 입력(zod)에는 없고 모델에게만 보인다. */
export const NEXT_KEY = "next_steps";

/**
 * 모델에게 보이는 칸. 늘 채우게(required) 두고, 남은 일이 없으면 빈 배열이다. 빠뜨려도 막지 않는다.
 * 쓰는 법(무엇을 적고 quote는 사용자 말 그대로)은 시스템 프롬프트 맨 앞 한 문장이 한 번 말한다. 이 칸은 모든 쓰기 도구에 붙어
 * 설명을 여기 두면 도구 수만큼 되풀이된다(6단계: 보드 턴 스키마 약 330자 × 쓰기 도구 수).
 */
const NEXT_SCHEMA = {
  type: "array",
  maxItems: STEP_LIMIT,
  description: "저장 뒤 이어 할 일, 없으면 []",
  items: { type: "object", properties: { tool: { type: "string" }, quote: { type: "string" } }, required: ["tool", "quote"] },
};

/** 쓰기 도구의 모델용 인자에 남은 일 칸을 붙인다. */
export const withNextSteps = (parameters) => ({
  ...parameters,
  properties: { ...(parameters?.properties || {}), [NEXT_KEY]: NEXT_SCHEMA },
  required: [...(parameters?.required || []), NEXT_KEY],
});

/**
 * 모델 인자에서 남은 일 칸을 떼어 도구 입력만 돌려준다. 남은 일은 ctx.nextSteps에 {tool, purpose, quote} 모양으로 둔다
 * (목적은 사용자 말). 쓰기 호출마다 새로 정하되, 카드 전에 돌려보내진 호출의 것은 이어 받는다.
 */
export const splitNextSteps = (raw, ctx) => {
  const has = raw && typeof raw === "object" && !Array.isArray(raw) && NEXT_KEY in raw;
  const { [NEXT_KEY]: list, ...input } = has ? raw : { ...(raw || {}) };
  const next = (Array.isArray(list) ? list : [])
    .filter((one) => one && typeof one === "object")
    .map((one) => ({ tool: String(one.tool ?? "").trim(), purpose: String(one.quote ?? "").trim(), quote: String(one.quote ?? "").trim() }));
  // 카드가 나기 전 돌려보내진 호출이 적은 남은 일은 턴에 맡겨 두고, 다시 부르며 칸을 비워도 그것을 쓴다(#1927 12-19:
  // 첫 manage_board가 입력 오류로 돌아온 뒤 빈 next_steps로 다시 불러 카드 뒤 단계가 사라졌다). 호출마다 ctx는 새로 복사되니 턴(writeTurn)에 둔다.
  const turn = ctx?.writeTurn && !ctx.writeTurn.issued ? ctx.writeTurn : null;
  if (turn && next.length) turn.heldSteps = next;
  // 계획 카드의 「진행」 턴은 계획이 카드 뒤 단계를 정했다(agent/agentPlan.js planStepsAfterCard). 모델이 적은 것이 덮지 않는다:
  // 덮으면 계획에 없던 일이 붙거나, quote가 어긋난 단계로 계획이 통째 버려졌다(측정 sc-reminder-then-list, 카드 뒤 단계 0개).
  const planned = Array.isArray(ctx?.writeTurn?.planSteps) ? ctx.writeTurn.planSteps : null;
  if (ctx && typeof ctx === "object") ctx.nextSteps = planned || (next.length ? next : turn?.heldSteps || []);
  return has ? input : raw;
};

/**
 * 남은 일 가운데 만든 것을 공개로 바꾸라는 일이 있는가("만들고 공개로 바꿔 줘"). 그러면 새 글은 비공개 초안으로 만든다.
 * 바꾸는 말 없이 「공개로 올려 줘」「바로 공개로 만들어 줘」를 모델이 남은 일로 적은 것은 지금 만드는 일 자체다
 * (#1757 49R: 그 줄 때문에 「공개로 올려 줘」가 비공개 초안 카드가 됐다). 그 줄은 카드가 공개로 하므로 계획에도 붙지 않는다(ownRequest).
 */
export const publishesLater = (ctx) =>
  (ctx?.nextSteps || []).some((step) => {
    const wants = afterSaveActions(step.quote);
    return wants.publish && wants.change;
  });

/** 지금 사용자가 쓸 수 있는 쓰기 도구면 "write". 권한은 이어 갈 때 다시 본다. */
export const kindWith = (ctx, findTool) => (name) => {
  const tool = findTool(name);
  if (!tool) return null;
  if (ctx?.skillGate) {
    const decision = evaluateSkillAccess({
      actor: ctx.skillGate.actor,
      flags: ctx.skillGate.flags,
      chip: ctx.skillGate.chip,
      capability: tool.meta,
      phase: "execute",
    });
    if (decision.decision === "deny") return null;
  }
  return tool.meta?.kind === "write" ? "write" : "read";
};

const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();

// 카드 항목 입력의 action 값(도구 enum, 영어)이 하는 저장 뒤 일. 새 말 규칙 없이 도구가 이미 받은 값을 읽는다.
const ACTION_DOES = [
  ["remove", /^(delete|remove|purge)/],
  ["publish", /^(publish|unpublish)/],
  ["move", /^move/],
  ["change", /^(rename|update|edit|change|move|limit|classroom|time)/],
];
/** 카드 항목이 이 일(verbs)을 모두 하는가. 새로 만들며 공개하는 카드(input.publish)도 공개를 한다. */
const cardDoes = (items, verbs) => {
  const done = new Set(
    items.flatMap((item) => [
      ...ACTION_DOES.filter(([, re]) => re.test(String(item?.input?.action || ""))).map(([key]) => key),
      ...(item?.input?.publish === true ? ["publish"] : []),
    ])
  );
  return items.length > 0 && verbs.every((verb) => done.has(verb));
};
/** 따옴표 이름이 모두 카드 항목(입력·제목·요약) 안에 있는가. 이름이 없으면 참. */
const namesIn = (names, items) => {
  const texts = items.flatMap((item) => [...inputTexts([item]), squash(item?.title), squash(item?.summary)]).filter(Boolean);
  return names.every((name) => texts.some((text) => text.includes(name)));
};

/** 카드 항목 입력의 글 값(띄어쓰기를 지움). 따옴표 이름이 이 카드가 다루는 대상인지 본다. */
const inputTexts = (items) =>
  items
    .flatMap((item) => Object.values(item?.input || {}))
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .filter((value) => typeof value === "string")
    .map(squash);

/**
 * 사용자 자신의 말에서 따옴표로 준 글 가운데 이번 턴 카드 항목(입력·제목·요약) 어디에도 없는 것.
 * 카드를 낸 뒤 모델이 남은 일(next_steps)을 적지 않으면 그 일은 카드를 누른 뒤 조용히 사라졌다(#1494 #1720 45R).
 */
/**
 * 카드 글과 따옴표 이름을 맞출 때 쓰는 열쇠: 빈칸과 칸 나눔 표시(| / · , : ;)를 뺀다. 카드는 교과목을 「교과 / 과목」,
 * 표 줄을 「| 4교시 | 과학 |」로 적어 「[피클 시험] 68R 교과」·「4교시 과학」이 카드에 없다고 했다(#1907 68R).
 */
const cardKey = (value) => squash(value).replace(/[|/·,:;\\"'“”‘’「」]+/g, "");
const DIGIT = /\d/;
const TELLING_WORDS = 3;
/**
 * 날짜 꼴만 다르게 카드에 든 문장인가. 「4월 12일 재면담 후 결과를 보호자께 안내한다」가 「2027. 4. 12.(월) 재면담 후 …」로 들어 있는데
 * 카드에 없다고 알렸다(2026-12-28 #2847 28묶음). 수가 든 낱말을 뺀 나머지가 이어져 있고 수도 모두 카드에 있을 때만 든 것으로 본다.
 */
const datedOnCard = (name, card) => {
  const words = name.split(/\s+/);
  const plain = words.filter((word) => !DIGIT.test(word));
  if (plain.length === words.length || plain.length < TELLING_WORDS) return false;
  return card.includes(cardKey(plain.join(""))) && (name.match(/\d+/g) || []).every((number) => card.includes(number));
};

const cardText = (items) => cardKey(items.map((item) => `${JSON.stringify(item?.input || {})} ${item?.title || ""} ${item?.summary || ""}`).join(" "));
const LIST_MARK = /[,，、/·]/;
/** 「퇴적암, 변성암, 역암」처럼 묶어 준 목록이 카드에 하나씩 나뉘어 모두 들었는가. */
const listOnCard = (name, card) => {
  const parts = name.split(LIST_MARK).map(cardKey).filter(Boolean);
  return parts.length > 1 && parts.every((part) => card.includes(part));
};

export const uncoveredNames = (ctx) => {
  const items = ctx?.writeTurn?.items || [];
  if (!items.length) return [];
  const card = cardText(items);
  // 앞 카드에 있던 말이 고친 카드에 없으면 사용자가 빼거나 바꾸라고 한 것이다. 남은 일이 아니다(2026-12-28 #2847 33묶음: 뺀 보기를 카드에 없다고 알림).
  const before = cardText(openCardOf(ctx)?.items || []);
  const seen = new Set();
  return quotedNames(ownWords(ctx)).filter((name) => {
    const key = cardKey(name);
    if (!key || seen.has(key) || card.includes(key) || before.includes(key) || datedOnCard(name, card) || listOnCard(name, card)) return false;
    seen.add(key);
    return true;
  });
};

/**
 * 지금 카드가 하는 바로 그 요청을 남은 단계로 적은 것인가. 그런 단계는 버리고 사용자에게 알리지도 않는다.
 * admin-tools r7(2026-12-17): 「이번 학기 수강신청은 1학년만 할 수 있게 해 줘」 권한 예외 카드에 같은 문장이 남은 단계로 붙고,
 * r8: 「기록 양식에 '[측정] 독서 기록' 항목을 새로 만들어 줘. 칸은 …」 카드에 첫 문장이 남은 단계로 붙었다.
 * 첫 쓰기는 요청의 첫 일이므로, 사용자 말의 앞머리를 그대로 quote로 적고 저장 뒤 할 일(고치기·옮기기·지우기·공개·보여 주기)이 없으며
 * 카드와 같은 도구인 단계가 그 요청이다. 말 전체가 아니면 quote의 따옴표 이름이 모두 카드 입력에 있을 때만 그렇게 본다
 * (「A 해 주고 B 해 줘」에서 모델이 B부터 카드로 만들었을 때 A 단계를 버리지 않게). 대상 이름만 적은 단계도 그 요청이다.
 */
export const ownRequest = (step, ctx) => {
  const quote = squash(step?.quote);
  const said = squash(ctx?.userMessage);
  if (!quote) return false;
  // 대상 이름만 적은 단계는 할 일이 아니라 지금 카드의 대상이다(#1702: 글 삭제 카드 뒤 「[피클 시험] 42R 다단계 글」 단계가
  // 지운 글을 다시 찾다 실패했다). 사용자가 따옴표로 부른 이름이거나 카드 입력 값 그대로면 버린다.
  // 다만 카드가 사용자가 부른 다른 이름을 다루고 있으면 이 이름은 카드 대상이 아니라 다음 일의 값이다: 「'준비' 일정 추가하고 제목을
  // '리허설'로 바꿔 줘」의 이름 바꾸기 단계가 '리허설'만 적어 버려졌다(비용 줄이기 기준선 12-18 sc-event-then-rename, r12까지 통과).
  const named = quotedNames(ctx?.userMessage || "").map(squash);
  const texts = inputTexts(ctx?.writeTurn?.items || []);
  if (texts.includes(quote)) return true;
  if (named.includes(quote) && !named.some((name) => name !== quote && texts.includes(name))) return true;
  const all = ctx?.writeTurn?.items || [];
  const items = all.filter((item) => item?.toolName === step.tool);
  // 저장 뒤 할 일(지우기·공개 …)이 든 줄은 따로 할 일이다. 다만 카드 자신이 그 일을 하면(지우기 카드에 「지워 줘」, 공개로 만드는
  // 카드에 「공개로 올려 줘」) 카드의 요청이다(#1159 49R·#1757 49R: 카드를 누른 뒤 같은 일을 다시 냈다). 같은 도구면 따옴표 이름이
  // 카드와 다르지 않을 때, 다른 도구면 따옴표 이름이 있고 모두 카드에 있을 때만 그렇게 본다(「가 지우고 '나'도 지워 줘」는 남김).
  const wants = afterSaveActions(step.quote);
  const verbs = Object.keys(wants).filter((key) => wants[key]);
  const names = quotedNames(step.quote).map(squash).filter(Boolean);
  if (verbs.length && said.includes(quote)) {
    if (cardDoes(items, verbs) && namesIn(names, items)) return true;
    if (names.length && cardDoes(all, verbs) && namesIn(names, all)) return true;
  }
  if (!said.startsWith(quote)) return false;
  if (verbs.length) return false;
  if (quote === said) return true;
  if (!items.length || !names.length) return false;
  const own = inputTexts(items);
  return names.every((name) => own.includes(name));
};

/**
 * 같은 턴의 뒤 쓰기가 카드에 함께 담길 때(writeConfirm 묶음 카드) 부른다. 앞 쓰기가 걸어 둔 계획에서 이 쓰기가 하는 단계를 끝난 것으로 적고,
 * 남은 단계가 없으면 계획을 떼어 이번 쓰기가 적은 남은 일로 새로 붙게 한다(core/stepPlan.js coverSteps, #1916).
 */
export const coverByCard = (ctx, item) => {
  const turn = ctx?.writeTurn;
  if (!turn?.plan || turn.planRef || turn.separate || !item?.toolName) return;
  const next = coverSteps(turn.plan, item.toolName);
  if (next) turn.plan = next;
  else delete turn.plan;
};

/**
 * 사용자 말이 하라는 공개·지우기 가운데 이 턴 카드도, 카드에 붙은 대기 단계도 하지 않는 것(#1927 61R: 세 단계 요청에서 공개 단계가
 * 말없이 빠졌다). 새로 만드는 카드에서만 본다(고치기·지우기 카드는 카드 자신이 그 일이다). 단계를 지어 붙이지 않고 답에 밝힌다(agent/leftSteps.js).
 */
export const leftActions = (ctx) => {
  const turn = ctx?.writeTurn;
  const all = turn?.items || [];
  if (!turn?.issued || turn.planRef || !all.length || all.some((item) => item?.pin)) return [];
  const wants = afterSaveActions(ownWords(ctx));
  const planned = (turn.plan?.steps || []).filter((one) => one.status === "pending" || one.status === "awaiting").map((one) => afterSaveActions(one.quote));
  return ["publish", "remove"].filter((key) => wants[key] && !cardDoes(all, [key]) && !planned.some((one) => one[key]));
};

/** 글자와 숫자만(띄어쓰기·문장부호·따옴표 모양은 보지 않음). */
const letters = (value) => String(value ?? "").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

/**
 * 남은 일 하나에 요청 말 전체를 적었다(#1927, regress rg-steps-board-three 12-18: 「비공개 보드 만들고, 글 올리고, 공개로 바꿔 줘」
 * 보드 카드에 단계가 그 문장 하나뿐이었다). 쓰기 단계면 그대로 붙일 때 카드를 누른 뒤 카드가 한 일(보드 만들기)까지 다시 하고, 글·공개는 한 단계에 뭉친다.
 * 카드에 없는 따옴표 이름(다른 대상)이 말에 있을 때만 그렇게 본다: 「'가' 만들고 다시 지워 줘」는 남은 일이 하나라 그대로 붙는다(#1159 49R 테스트).
 * 보여 주기 같은 읽기 단계는 그 부분만 하니 요청 전체를 적어도 둔다(sc-reminder-then-list).
 */
const wholeAsk = (step, ctx) => {
  const own = letters(ownWords(ctx));
  return own.length > 0 && [step?.quote, step?.purpose].some((text) => letters(text) === own);
};

/** 붙이지 않고 모델에게 나눠 다시 적게 한다. 모델이 다시 부르지 않아도 카드에 없는 따옴표 일은 답 끝에 밝힌다(agent/leftSteps.js). */
const wholeAskNote = (ctx) => {
  ctx.nextSteps = [];
  Object.assign(ctx.writeTurn, { stepsNudged: true, uncovered: uncoveredNames(ctx) });
  return " 남은 일에 요청 전체를 적어 붙이지 않았습니다. 그대로 두면 카드를 누른 뒤 이 카드의 일까지 다시 합니다. 이 카드가 하지 않는 나머지만 일마다 하나씩(tool, quote: 사용자 말의 그 부분) 적어 같은 입력으로 한 번 더 부르세요.";
};

/**
 * 카드를 낸 뒤 부른다. 쓰기 인자로 받은 남은 일을 카드에 계획으로 붙였으면 모델에게 줄 한 문장, 아니면 "".
 * 이어 하는 턴(planRef)이면 새로 짓지 않는다(그 턴은 이미 계획 안의 한 단계다). 앞 쓰기가 이미 계획을 붙였으면 두지만,
 * 단계마다 따로 승인하라고 해서 붙인 쓰기 단계(#1364, lib/separateCards.js)는 앞에 두고 이번 남은 일을 뒤에 잇는다.
 */
export const attachNextSteps = async (ctx, findTool) => {
  const makeNow = (ctx?.nextSteps || []).filter((step) => madeThisTurn(step.tool));
  if (!makeNow.length) return attachSteps(ctx, findTool);
  // 초안 만들기는 카드 뒤 단계가 될 수 없다. 붙이려다 버리면 답은 「카드를 누르면 시작합니다」라고 하고 아무도 하지 않는다.
  ctx.nextSteps = ctx.nextSteps.filter((step) => !madeThisTurn(step.tool));
  const now = ` 저장을 기다리지 않는 일입니다. 이번 턴에 아직 하지 않았으면 답하기 전에 지금 하세요: ${makeNow.map((step) => `${step.tool}(「${step.quote}」)`).join(", ")}.`;
  return `${await attachSteps(ctx, findTool)}${now}`;
};

/** 계획 카드에서 확인받은 목적이 따로 적힌 단계(agent/agentPlan.js planStepsAfterCard). 모델이 적은 남은 일은 목적이 곧 quote다. */
const confirmedAim = (step) => step.purpose !== step.quote;

const attachSteps = async (ctx, findTool) => {
  const turn = ctx?.writeTurn;
  const steps = (ctx?.nextSteps || []).filter((step) => confirmedAim(step) || !ownRequest(step, ctx));
  if (!steps.length || !turn?.issued || !turn.cardId || turn.planRef || (turn.plan && !turn.separate)) return "";
  // findTool은 쓰기 도구만 안다. 다시 읽기 단계의 읽기 도구는 등록부에서 찾는다(도구 정의가 다 읽힌 뒤라 순환 없음).
  const { getTool } = await import("../registry.js");
  const lookup = (name) => findTool(name) || getTool(name);
  if (steps.some((step) => kindWith(ctx, lookup)(step.tool) === "write" && !confirmedAim(step) && wholeAsk(step, ctx)) && uncoveredNames(ctx).length) return wholeAskNote(ctx);
  const earlier = turn.separate ? stepsOf(turn.plan) : [];
  const built = buildPlan({ steps: [...earlier, ...steps], own: ownWords(ctx), toolKind: kindWith(ctx, lookup), isShow: showsOnly, fits: quoteCarries });
  // 붙이지 못했거나 건너뛴 단계가 있으면 카드에 없는 따옴표 일을 적어 둔다. 모델이 알리지 않아도 답 끝에 밝힌다(agent/leftSteps.js, #1833:
  // 첫 호출에 적은 남은 일이 붙지 않으면 알림 줄도 없이 카드를 누른 뒤 댓글이 사라졌다).
  if (!built.ok || built.plan.steps.some((one) => one.status === "skipped")) Object.assign(turn, { stepsNudged: true, uncovered: uncoveredNames(ctx) });
  if (!built.ok) return ` 남은 일은 카드에 붙이지 않았습니다: ${built.message}`;
  if (earlier.length) built.plan.steps = keepFlags(turn.plan, built.plan.steps);
  await setPlan(ctx.academyId, turn.cardId, built.plan);
  turn.plan = built.plan;
  ctx.nextSteps = [];
  const waiting = built.plan.steps.filter((one) => one.status === "pending").length;
  const skipped = built.plan.steps.filter((one) => one.status === "skipped");
  const notice = skipped.length ? ` 이어 하지 않는 일이 있습니다. 답에서 사용자에게 알리세요: ${planStatusLines({ steps: skipped }).join(" / ")}` : "";
  return ` 남은 일 ${waiting}개를 카드에 붙였습니다. 사용자가 카드를 누르면 저장 뒤에 이어 합니다. 지금 그 일을 하거나 미리 읽지 말고, 다시 요청하라고 하지 마세요.${notice}`;
};

/**
 * 새로 만드는 카드(pin 없음)인데 남은 일 칸이 비었고, 사용자 말에 만든 것을 고치거나 옮기거나 지우거나 공개하라는 말이 있으면
 * 모델에게 한 번 알린다. 7단계 측정에서 「일정 만들고, 만든 다음 모레로 옮겨 줘」의 옮기기를 모델이 칸에 적지 않고
 * 「저장한 뒤 이어서 하시면 됩니다」라고 사용자에게 넘겼다. 단계를 말에서 뽑지는 않는다(계획 3단계): 같은 입력에 next_steps만 채워
 * 다시 부르면 카드는 그대로 두고 남은 일만 붙는다(writeConfirm.proposeWrite 같은 항목 길). 보여 주기는 카드가 다시 읽어 싣는다.
 */
export const missedStepsNote = (ctx, item) => {
  const turn = ctx?.writeTurn;
  const failedFirst = failedBeforeCardNote(ctx, item);
  if (failedFirst) return failedFirst;
  if (!turn?.issued || turn.plan || turn.planRef || turn.stepsNudged) return "";
  // 사용자가 따옴표로 준 글 가운데 이 카드에 없는 것(#1494 #1720). 낱말 목록이 아니라 카드 입력과 견준 사실이라
  // 「댓글 '…' 달아 줘」「사본에 단답 '개점' 더해 줘」처럼 고치기·공개가 아닌 뒷일도, 고치기 카드(pin)에서도 잡는다.
  const left = uncoveredNames(ctx);
  const wants = afterSaveActions(ownWords(ctx));
  const acts = !item?.pin && ["change", "move", "remove", "publish"].some((action) => wants[action]);
  if (!left.length && !acts) return "";
  turn.stepsNudged = true;
  turn.uncovered = left;
  if (left.length) {
    return ` 사용자가 따옴표로 준 것 가운데 이 카드에 없는 것: ${left.map((name) => `「${name}」`).join(", ")}. 카드를 누른 뒤 할 일(댓글, 사본 고치기 등)이면 같은 도구를 같은 입력에 next_steps(tool, quote: 사용자 말의 그 부분)만 채워 한 번 더 부르세요. 카드는 그대로이고 남은 일만 붙습니다. 이번 카드에 더 담을 쓰기면 그 도구를 부르고, 이미 한 일이거나 대상 이름이면 그대로 답하세요.`;
  }
  return " 사용자 말에 만든 뒤 고치기·옮기기·지우기·공개 같은 이어 할 일이 있으면, 같은 도구를 같은 입력에 next_steps만 채워 한 번 더 부르세요. 카드는 그대로이고 남은 일만 붙습니다. 그런 일이 없으면 그대로 답하세요.";
};

/** 같은 항목을 next_steps와 함께 다시 부른 호출: 카드는 두고 남은 일만 붙인다. 붙일 것이 없으면 null. */
export const attachToSameCard = async (ctx, findTool) => {
  if (!(ctx?.nextSteps || []).length) return null;
  const after = await attachNextSteps(ctx, findTool);
  if (!after) return null;
  return { summary: `확인 카드는 그대로입니다.${after}`, readOnly: true };
};

/**
 * 이번 턴 카드가 아직 저장 전인데 다른 쓰기가 대상을 찾지 못했을 때 붙이는 말(#1720).
 * 「복사해서 사본을 만들고, 사본에서 문항을 고쳐 줘」: 복제 카드를 낸 뒤 사본 고치기를 바로 불러 「사본을 찾지 못했습니다」를 받고,
 * 카드는 준비됐는데 답은 실패로 끝났다. 카드를 누르기 전에는 카드가 만들 것이 없으니 못 찾는 것이 정상이다.
 * 말에서 단계를 뽑지 않는다: 그 카드를 같은 입력에 next_steps만 채워 다시 부르면 카드에 남은 일로 붙는다(attachToSameCard).
 */
export const waitsOnCardNote = (ctx, toolName) => {
  // 순서가 거꾸로(고치기를 먼저 불러 실패, 그 뒤 복제 카드)여도 카드가 날 때 알리도록 실패한 도구를 적어 둔다.
  if (ctx?.writeTurn && toolName) ctx.writeTurn.failedTools = [...new Set([...(ctx.writeTurn.failedTools || []), toolName])];
  const pending = (ctx?.writeTurn?.items || []).filter((item) => item?.toolName && item.toolName !== toolName);
  if (!pending.length) return "";
  const names = [...new Set(pending.map((item) => item.toolName))].join(", ");
  return ` 이번 턴 확인 카드(${pending.map((item) => `「${item.title || item.toolName}」`).join(", ")})는 아직 저장 전입니다. 이 일이 그 카드를 누른 뒤에 생기거나 바뀌는 것(사본·새 항목)을 대상으로 한다면 지금 못 찾는 것이 정상이니 실패라고 답하지 말고, 그 카드의 도구(${names})를 앞과 같은 입력에 next_steps(tool: ${toolName}, quote: 사용자 말의 그 부분)만 채워 다시 부르세요. 카드와 상관없는 실패면 까닭을 그대로 알리세요.`;
};

/** 이번 턴에 앞서 대상을 못 찾은 쓰기가 있고 지금 다른 도구의 카드가 났을 때 한 번 붙이는 말(#1720 거꾸로 순서). */
const failedBeforeCardNote = (ctx, item) => {
  const turn = ctx?.writeTurn;
  const failed = (turn?.failedTools || []).filter((name) => name !== item?.toolName);
  if (!failed.length || turn.failedNoted || turn.plan || turn.planRef) return "";
  turn.failedNoted = true;
  return ` 이번 턴 앞서 ${failed.join(", ")} 호출이 실패했습니다. 그 일이 이 카드를 누른 뒤에 생기는 것(사본·새 항목)을 대상으로 한 것이면 실패가 아니니 실패라고 답하지 말고, 이 도구를 같은 입력에 next_steps(tool: ${failed[0]}, quote: 사용자 말의 그 부분)만 채워 다시 부르세요. 카드와 상관없는 실패면 까닭을 그대로 알리세요.`;
};

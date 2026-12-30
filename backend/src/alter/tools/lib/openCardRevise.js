/**
 * 새 확인 카드가 앞 턴의 누르지 않은 카드를 고친 것이면 앞 카드를 닫는다(core/openCard.js, #2863).
 * 닫지 않으면 고치기 전 내용도 눌러 저장할 수 있다. 앞 카드에 담긴 일이 모두 새 카드에 있거나, 사용자가 뺀 것만 없을 때 닫는다.
 */
import { cardChanges, openCardOf, revisedAt } from "../../core/openCard.js";
import { leftoverLine, leftoverValues, SAME_CARD } from "../../core/editTruth.js";
import { asksAnotherOne } from "../../routing/rules/anotherOne.js";
import { loadRecord, setPlan, spendRecord } from "../../skills/confirmationStore.js";
import { closeTask } from "../../skills/taskStore.js";

/** 새 카드에 담겼거나 새 카드가 대신하는 카드를 누를 수 없게 한다. closedBy: 사용자가 본 카드를 고친 것이면 revised, 보이기 전에 버린 것이면 dropped(관리자가 읽는 확인 기록에서 뺀다). plan: 남은 단계를 새 카드가 이어받으면 사본을 취소로 바꾸지 않는다. */
export const retireCard = async (academyId, id, { planMoved = false, closedBy = "dropped" } = {}) => {
  if (!id) return;
  const record = await loadRecord(academyId, id);
  if (!record || record.consumed) return;
  const payload = planMoved ? { ...record.payload, plan: undefined } : record.payload;
  await spendRecord(academyId, { ...record, payload, consumed: true, status: "cancelled", replaced: true, closedBy });
};

/** 보이지 않고 버리는 카드(runners/chat/pickBest.js). 「진행 중 작업」에 그 카드의 계획이 남지 않게 사본도 닫는다. */
export const dropCard = async (academyId, id) => {
  const plan = id ? (await loadRecord(academyId, id))?.payload?.plan : null;
  await retireCard(academyId, id);
  if (plan?.id) await closeTask(academyId, plan.id, "dropped");
};

/** 이 항목이 고친 앞 카드의 항목 번호. 하나 더 만들라는 말이거나 고친 것이 아니면 -1. */
export const revisionOf = (ctx, item) => (asksAnotherOne(ctx?.userMessage) ? -1 : revisedAt(openCardOf(ctx), item));

/**
 * 새 카드에 없는 앞 카드의 일이 사용자가 뺀 것인가. 바꾸지 않은 일까지 그대로 다시 담았으면 카드를 통째로 새로 낸 것이라, 없는 일은 뺀 것이다.
 * 고친 하나만 담았으면 나머지를 빠뜨렸을 수 있어 닫지 않는다. 「골든벨은 빼 줘」 뒤에 여섯 개짜리와 다섯 개짜리가 둘 다 눌러졌다(2026-12-30 #3223 83묶음).
 */
const reissued = (card, hits) => !card.plan && hits.some((one) => !cardChanges(card.items[one.revises].input, one.input).length);
const nameOf = ({ input }) => String(input?.title || input?.name || "").slice(0, 40);

/**
 * 카드를 낸 뒤. 앞 카드의 일이 모두 새 카드에 있으면 앞 카드를 닫고 그 id를 새 카드에 적는다(화면이 앞 카드를 닫는다).
 * @returns {Promise<{ replaces?: string, note: string, guide?: string }>} note는 모델에게 주는 사실, guide는 지킬 안내
 */
export const closeRevised = async (ctx, items, cardId) => {
  const card = openCardOf(ctx);
  const hits = card ? items.filter((one) => one.revises >= 0) : [];
  if (!hits.length) return { note: "" };
  const changes = hits.flatMap((one) => cardChanges(card.items[one.revises].input, one.input));
  const text = (input) => JSON.stringify(input ?? "");
  const stale = hits.flatMap((one) => leftoverValues({ prior: text(card.items[one.revises].input), next: text(one.input), request: ctx.userMessage }));
  const left = card.items.filter((_, i) => !hits.some((one) => one.revises === i));
  const guide = [changes.length || left.length ? "" : SAME_CARD, leftoverLine(stale)].filter(Boolean).join(" ");
  const diff = ` 앞 카드와 달라진 곳: ${changes.join(" / ") || "없음"}. 사용자가 말하지 않은 곳이 있으면 그곳을 앞 값으로 되돌려 같은 도구를 한 번 더 부르세요.`;
  if (card.cancelled) return { note: diff, guide }; // 이미 닫힌 카드
  if (left.length && !reissued(card, hits)) return { note: `${diff} 앞 카드에 함께 있던 ${left.length}가지는 이 카드에 없어 앞 카드도 그대로 있습니다. 함께 저장할 일이면 그 도구도 이번에 부르세요.`, guide };
  const planMoved = Boolean(card.plan && !ctx.writeTurn?.plan);
  await retireCard(ctx.academyId, card.id, { planMoved, closedBy: "revised" });
  if (planMoved) await setPlan(ctx.academyId, cardId, card.plan);
  const out = left.length ? ` 앞 카드에 있던 ${left.length}가지(${left.map((one) => `「${nameOf(one)}」`).join(", ")})는 이 카드에 없습니다. 사용자가 빼 달라고 한 것이 아니면 그 일도 같은 도구로 이번에 부르세요.` : "";
  return { replaces: card.id, note: `${diff} 앞 확인 카드는 이 카드로 바뀌어 닫혔습니다.${out}`, guide };
};

/**
 * 이 대화에서 아직 누르지 않은 확인 카드(#2862, #2863).
 *
 * 카드의 값은 서버에만 있고 대화 기록에는 답 글만 남는다. 그래서 「1번 보기에서 6은 빼 줘」라고 하면 모델이 앞 카드에 무엇이
 * 있었는지 몰라 처음부터 다시 지었고(말하지 않은 문항·제목이 바뀜), 저장된 활동을 고치는 도구를 불러 막혔고, 앞 카드는 눌러지는
 * 채로 남았다. 카드에 담긴 입력을 서버가 그대로 이번 턴 자료로 싣는다. 고친 카드가 앞 카드를 대신하는지는 두 입력을 견주어 정한다.
 */
import { dataBlock } from "./untrusted.js";

/** 자료로 싣는 입력의 최대 글자 수. 넘으면 싣지 않는다(잘린 입력으로 다시 부르면 뒤가 사라진다). */
export const OPEN_CARD_CHARS = 16000;
/** 앞 카드 값의 이만큼이 새 카드에 그대로 있으면 고친 카드로 본다. */
const SAME_SHARE = 0.5;
const DIFF_LIMIT = 12;

/** 카드 기록에서 이번 턴에 쓸 것만. 쓰기 도구 카드가 아니거나 이미 저장했거나 기한이 지났으면 null.
 * 취소한 카드는 cancelled로 싣는다: 고치려고 취소한 뒤 「기존 품의서에 반영해 줘」라고 하면 제출 도구도 앞 값도 없어 일반 문서로 바꿔 쓰고
 * 기안일이 빠졌다(2026-12-28 #2847 41~43묶음). */
export const openCardFrom = (record, { userId, now = Date.now() } = {}) => {
  const cancelled = record?.status === "cancelled";
  if (!record?.id || !(cancelled || (record.status === "pending" && !record.consumed)) || record.payload?.kind !== "tool") return null;
  if (!userId || String(record.actorId) !== String(userId) || !(new Date(record.expiresAt).getTime() > now)) return null;
  // 남은 단계를 이어 하는 카드는 계획이 있는 카드가 관리한다. 여기서 바꾸지 않는다.
  if (record.payload.planRef) return null;
  const items = (record.payload.items || [{ toolName: record.skillId, input: record.payload.input }]).filter((one) => one?.toolName && one.input);
  return items.length ? { id: String(record.id), items: items.map(({ toolName, input }) => ({ toolName, input })), plan: (!cancelled && record.payload.plan) || null, ...(cancelled && { cancelled }) } : null;
};

/** 이번 턴에 서버가 실어 준 카드(routes/alterTurnHandler → context.openCard). 없으면 null. */
export const openCardOf = (ctx) => {
  const card = ctx?.pageContext?.openCard;
  return card?.id && Array.isArray(card.items) && card.items.length ? card : null;
};

/** 그 카드를 만든 도구 이름. 업무 갈래가 닫혀 있어도 이번 턴에 싣는다. */
export const openCardTools = (ctx) => (openCardOf(ctx)?.items || []).map((one) => one.toolName);

/**
 * 앞 카드를 고치는 턴의 보드. 앞 카드에 이미 정해진 보드는 말하지 않으면 이어받고, 대화에서 나온 보드로 친다
 * (「4번만 고쳐 줘」에 어느 보드인지 다시 묻다가 멈췄다, 2026-12-26 #2847 20묶음).
 * @returns {{ name: string, heard: string|undefined }} pickBoard에 넘길 이름과 들은 말
 */
export const boardOnCard = (ctx, toolName, name = "") => {
  const held = String((openCardOf(ctx)?.items || []).find((one) => one.toolName === toolName)?.input?.board || "");
  return { name: name || held, heard: held && typeof ctx?.heard === "string" ? `${ctx.heard} ${held}` : ctx?.heard };
};

/** 입력을 「자리: 값」 줄로 편다. 빈 값은 뺀다. */
const flat = (value, path = "") => {
  if (value === undefined || value === null || value === "") return [];
  if (typeof value !== "object") return [[path, String(value).trim()]];
  return Object.entries(value).flatMap(([key, one]) => flat(one, Array.isArray(value) ? `${path}[${Number(key) + 1}]` : path ? `${path}.${key}` : key));
};
const noIndex = (path) => path.replace(/\[\d+\]/g, "[]");

/** 앞 입력의 값 가운데 새 입력에도 있는 몫(0~1). 목록에서 하나를 빼도 나머지는 같은 값으로 센다. */
export const keptShare = (before, after) => {
  const left = flat(after).map(([path, value]) => `${noIndex(path)}=${value}`);
  const old = flat(before).map(([path, value]) => `${noIndex(path)}=${value}`);
  if (!old.length) return 0;
  const kept = old.filter((one) => {
    const at = left.indexOf(one);
    if (at < 0) return false;
    left.splice(at, 1);
    return true;
  });
  return kept.length / old.length;
};

/** 새 입력이 고친 앞 카드의 항목 번호. 고친 것이 아니면 -1. */
export const revisedAt = (card, { toolName, input }) => {
  let best = -1;
  let share = 0;
  (card?.items || []).forEach((one, i) => {
    const now = one.toolName === toolName ? keptShare(one.input, input) : 0;
    if (now >= SAME_SHARE && now > share) [best, share] = [i, now];
  });
  return best;
};

const clip = (text) => (text.length > 60 ? `${text.slice(0, 59)}…` : text);

/** 앞 카드에서 달라진 값(자리: 앞 → 뒤). 모델이 말하지 않은 곳을 바꿨는지 스스로 본다. */
export const cardChanges = (before, after) => {
  const old = new Map(flat(before));
  const next = new Map(flat(after));
  const rows = [...new Set([...old.keys(), ...next.keys()])]
    .filter((path) => old.get(path) !== next.get(path))
    .map((path) => `${path}: ${old.has(path) ? clip(old.get(path)) : "(없음)"} → ${next.has(path) ? clip(next.get(path)) : "(없음)"}`);
  return rows.length > DIFF_LIMIT ? [...rows.slice(0, DIFF_LIMIT), `그 밖 ${rows.length - DIFF_LIMIT}곳`] : rows;
};

/** 턴 자료에 넣을 카드의 입력(agent/turnData.js). */
export const openCardTurnData = (card) => {
  if (!card) return "";
  const json = JSON.stringify(card.items.map((one) => ({ tool: one.toolName, input: one.input })));
  if (json.length > OPEN_CARD_CHARS) return "";
  if (card.cancelled)
    return [
      "[사용자가 취소한 확인 카드] 저장되지 않았습니다. 아래가 그 카드에 담겼던 값 전부입니다.",
      "그 내용을 바꾸거나 줄이거나 더해 달라는 말, 다시 해 달라는 말이면 일반 문서로 바꾸지 말고 같은 도구를 아래 input 그대로 다시 부르되 말한 곳만 바꾸세요. 말하지 않은 날짜·이름·값·항목은 글자 그대로 둡니다. 취소한 카드는 다시 누를 수 없으니 새 카드가 있어야 합니다.",
      "이 카드와 상관없는 말이면 쓰지 않습니다.",
      dataBlock("open_card", json, { json: true }),
    ].join("\n");
  return [
    "[아직 누르지 않은 확인 카드] 사용자 화면에 있고 저장되지 않았습니다. 아래가 카드에 담긴 값 전부입니다.",
    "이 카드의 내용을 바꾸라는 말이면, 저장된 것을 찾거나 고치는 도구가 아니라 같은 도구를 아래 input 그대로 다시 부르되 말한 곳만 바꾸세요. 말하지 않은 제목·항목·종류·보기는 글자 그대로 둡니다. 새 카드가 나오면 이 카드는 닫힙니다.",
    "이 카드와 상관없는 말이면 쓰지 않습니다.",
    dataBlock("open_card", json, { json: true }),
  ].join("\n");
};

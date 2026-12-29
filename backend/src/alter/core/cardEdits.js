/**
 * 확인 카드에서 사람이 고칠 수 있는 칸: 받는 사람 빼기와 보낼 글(예: 응답 요청 알림). 고르는 칸(cardChoice.js)과 같은 길을 쓴다:
 * 도구가 plan.edits로 내고, 카드 기록(payload.edits)에 두었다가, 누를 때 화면이 보낸 값을 기록과 맞춰 보고 입력에 넣는다.
 *
 * 받는 사람은 카드에 있던 사람 가운데서 빼기만 할 수 있다(더하기는 없다). 글은 정한 길이까지다.
 * 글을 고치지 않았으면 입력에 넣지 않는다: 서버가 받는 사람의 화면 언어로 기본 글을 보낸다.
 * No domain imports.
 */

const PEOPLE_MAX = 200;
const text = (value) => String(value ?? "");

/** 화면에 보낼 모양. 그릴 칸이 없으면 null. */
export const publicEdits = (edits) => {
  const people = Array.isArray(edits?.people?.options)
    ? edits.people.options.slice(0, PEOPLE_MAX).map((one) => ({ key: text(one.key), label: text(one.label) }))
    : [];
  const message = edits?.message;
  const shown = {
    ...(people.length ? { people } : {}),
    ...(message
      ? { message: { value: text(message.value), max: Number(message.max) || 200, ...(message.notice?.key ? { notice: { key: text(message.notice.key), params: message.notice.params || {} } } : {}) } }
      : {}),
  };
  return Object.keys(shown).length ? shown : null;
};

const invalid = (message) => ({ error: { ok: false, code: "INVALID", message } });

/**
 * 누를 때 고친 값을 카드 기록의 입력에 넣는다. 카드에 그 칸이 없으면 보낸 값을 버린다.
 * 사람을 골라 넣으면 카드 전체 명단의 표시(pin)는 뺀다: 도구가 고른 사람 하나하나가 아직 대상인지 본다.
 * @param {object|null} record
 * @param {{ people?: string[], message?: string }|undefined} edits 요청 본문의 값(모양을 믿지 않는다)
 * @returns {{ record: object|null } | { error: { ok: false, code: string, message: string } }}
 */
export const applyCardEdits = (record, edits) => {
  const offered = record?.payload?.edits;
  if (!offered || !record.payload.input || !edits || typeof edits !== "object") return { record };
  const input = { ...record.payload.input };
  let pin = record.payload.pin;
  if (offered.people && Array.isArray(edits.people)) {
    const keys = new Set(offered.people.options.map((one) => text(one.key)));
    const picked = [...new Set(edits.people.map(text))];
    if (!picked.length) return invalid("받는 사람을 한 명 이상 남겨 주세요.");
    if (picked.some((key) => !keys.has(key))) return invalid("카드에 없는 사람이 들어 있습니다. 다시 요청해 주세요.");
    if (picked.length < keys.size) {
      input[offered.people.field] = picked;
      pin = undefined;
    }
  }
  if (offered.message && typeof edits.message === "string") {
    const said = edits.message.trim();
    if (!said) return invalid("보낼 글을 적어 주세요.");
    if (said.length > offered.message.max) return invalid(`보낼 글은 ${offered.message.max}자까지입니다.`);
    if (said !== text(offered.message.value).trim()) input[offered.message.field] = said;
  }
  return { record: { ...record, payload: { ...record.payload, input, pin } } };
};

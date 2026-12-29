/**
 * One-time confirmation cards. No domain imports.
 * A card is spent on the first proceed, apply, or cancel.
 */

import { createHash, randomBytes } from "crypto";
import { choiceNote, publicChoice } from "./cardChoice.js";
import { publicEdits } from "./cardEdits.js";
import { cleanSayMap, saidOf } from "./say.js";
import { clipWords } from "./text.js";

const STAGES = new Set(["propose", "propose_execute", "before_execute", "before_apply"]);

export const confirmationFingerprint = (skillId, request) =>
  createHash("sha256")
    .update(`${String(skillId || "")}\n${String(request || "").trim()}`)
    .digest("hex")
    .slice(0, 24);

/**
 * @param {{ skillId: string, stage: string, actorId?: string, schoolId?: string, request?: string, conversationId?: string, ttlMs?: number, now?: number }} input
 */
export const issueConfirmation = ({
  skillId,
  stage,
  actorId = "",
  schoolId = "",
  request = "",
  conversationId = "",
  ttlMs = 24 * 60 * 60 * 1000,
  now = Date.now(),
} = {}) => {
  if (!STAGES.has(stage)) throw new Error(`확인 단계가 올바르지 않습니다: ${stage}`);
  const at = Number(now) || Date.now();
  return {
    id: randomBytes(16).toString("hex"),
    skillId: String(skillId || ""),
    stage,
    actorId: String(actorId || ""),
    schoolId: String(schoolId || ""),
    request: String(request || "").slice(0, 2000),
    fingerprint: confirmationFingerprint(skillId, request),
    conversationId: conversationId ? String(conversationId) : "",
    createdAt: new Date(at).toISOString(),
    expiresAt: new Date(at + ttlMs).toISOString(),
    consumed: false,
    status: "pending",
  };
};

/** 이미 쓴 카드에 돌려주는 답. 저장소가 겹친 요청을 걸러 냈을 때도 같은 답을 쓴다. */
export const spentConfirmation = () => ({
  ok: false,
  code: "CONSUMED",
  message: "이미 사용한 확인입니다. 다시 요청해 주세요.",
});

/**
 * @param {object|null} record
 * @param {{ actorId?: string, action?: string, now?: number }} input
 */
export const redeemConfirmation = (record, { actorId = "", action = "", now = Date.now() } = {}) => {
  if (!record) return { ok: false, code: "NOT_FOUND", message: "확인을 찾을 수 없습니다." };
  if (String(record.actorId || "") !== String(actorId || "")) {
    return { ok: false, code: "FORBIDDEN", message: "이 확인은 다른 계정의 것입니다." };
  }
  if (record.consumed || record.status === "consumed" || record.status === "cancelled") {
    return spentConfirmation();
  }
  const expires = new Date(record.expiresAt).getTime();
  if (!expires || expires <= now) {
    return {
      ok: false,
      code: "EXPIRED",
      message: "확인 시간이 지났습니다. 다시 확인해 주세요.",
      restore: "reconfirm",
    };
  }
  if (action === "cancel") {
    return { ok: true, next: { ...record, consumed: true, status: "cancelled" } };
  }
  if (action === "apply") {
    if (record.stage !== "before_apply") {
      return { ok: false, code: "STAGE", message: "반영 전 확인이 아닙니다." };
    }
    return { ok: true, next: { ...record, consumed: true, status: "consumed" } };
  }
  if (action === "proceed") {
    if (record.stage === "before_apply") {
      return { ok: false, code: "STAGE", message: "이 확인은 반영 단계입니다." };
    }
    return { ok: true, next: { ...record, consumed: true, status: "consumed" } };
  }
  return { ok: false, code: "INVALID", message: "진행, 반영, 취소 중 하나를 선택해 주세요." };
};

/** 카드에 보이는 요약 글자 수. 도구는 사용자가 볼 내용이 이 안에 다 들어가게 만든다. */
export const CARD_SUMMARY_LIMIT = 300;

/** Fields the browser may keep. The request body stays on the server. */
const TOOL_ID = /^[a-z][a-z0-9_]{0,63}$/;
const clip = (value, limit) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, limit);

/** 글 전체를 보여야 하는 값(기안 본문)의 한도. 줄바꿈과 표를 그대로 둔다. */
const LONG_VALUE = 6000;

/**
 * 카드에 표로 보일 항목(#706). 글 한 문단보다 누르기 전에 값을 훑어보기 쉽다.
 * 묶음 카드는 한 가지마다 한 덩이다. 화면이 믿고 그릴 수 있게 크기와 모양을 여기서 정한다.
 * 덩이: { title?, danger?, note?, fields: [{ label, value, before?, long? }] }. before가 있으면 바뀌는 항목이다.
 * 글은 한국어 그대로 두고, 다른 언어 화면이 그릴 종류와 값은 옆의 i18n 칸에 싣는다(core/say.js):
 * 항목 i18n { label?, value?, before? }, 덩이 i18n { title?, note? }, 덩이 tool(그 일의 도구 id — 제목을 도구 이름으로 그릴 때).
 * 도구 plan.card는 한 덩이 또는 덩이 목록(새 수업의 기본 항목과 강의계획서 칸처럼 따로 보일 때).
 */
export const cardDetails = (details) => {
  if (!Array.isArray(details)) return null;
  const groups = details
    .slice(0, 3)
    .map((group) => {
      const fields = (Array.isArray(group?.fields) ? group.fields : [])
        .map((field) => {
          // 줄 이름은 고정 이름표(20자 안)가 보통이지만 수업·항목 이름이 올 때도 있다: 넘치면 낱말 사이에서 끊고 줄임표를 붙인다(「[Claude test] Book c」).
          const label = clipWords(field?.label, 20);
          const long = field?.long === true;
          const value = long ? String(field.value ?? "").trim().slice(0, LONG_VALUE) : clip(field?.value, 200);
          const hasBefore = field?.before !== undefined && field?.before !== null;
          const before = hasBefore ? clip(field.before, 200) : undefined;
          if (!label || (!value && !before)) return null;
          const i18n = cleanSayMap(field?.i18n, ["label", "value", "before"]);
          return { label, value, ...(long ? { long: true } : {}), ...(hasBefore && before !== value ? { before } : {}), ...(i18n ? { i18n } : {}) };
        })
        .filter(Boolean)
        .slice(0, 12);
      if (!fields.length) return null;
      const title = clip(group?.title, 40);
      const note = clip(group?.note, 400);
      // 주석·제목이 say·sayJoin으로 만든 글이면 그 종류를 알아본다(잘리지 않은 글만 — 잘리면 글이 달라 찾지 못한다).
      const i18n = cleanSayMap({ title: saidOf(title), note: saidOf(note), ...(group?.i18n || {}) }, ["title", "note"]);
      const tool = TOOL_ID.test(String(group?.tool || "")) ? String(group.tool) : "";
      return { ...(title ? { title } : {}), ...(group?.danger ? { danger: true } : {}), fields, ...(note ? { note } : {}), ...(tool ? { tool } : {}), ...(i18n ? { i18n } : {}) };
    })
    .filter(Boolean);
  return groups.length ? groups : null;
};

export const publicConfirmation = (record, { title = "", summary = "", summaryLimit = CARD_SUMMARY_LIMIT, details, i18n } = {}) => {
  if (!record) return null;
  const table = cardDetails(details);
  // 제목·요약의 종류와 값(다른 언어 화면용). 고르는 칸 주석이 붙은 요약은 글이 달라지므로 싣지 않는다.
  // 도구가 싣지 않았어도 say·sayJoin으로 만든 제목·요약이면 그 종류를 알아본다.
  const known = { title: saidOf(title), summary: saidOf(summary), ...(i18n || {}) };
  const said = cleanSayMap(choiceNote(record.payload?.choice) ? { title: known.title } : known, ["title", "summary"]);
  return {
    id: record.id,
    stage: record.stage,
    skillId: record.skillId,
    title: title || record.skillId,
    status: record.status,
    expiresAt: record.expiresAt,
    summary: `${String(summary || "").slice(0, summaryLimit)}${choiceNote(record.payload?.choice)}`,
    ...(table ? { details: table } : {}),
    ...(said ? { i18n: said } : {}),
    // 사람이 카드에서 고르는 칸(core/cardChoice.js). 넣을 값은 기록에만 두고 이름만 보낸다.
    ...(publicChoice(record.payload?.choice) ? { choice: publicChoice(record.payload.choice) } : {}),
    // 사람이 카드에서 고치는 칸(core/cardEdits.js): 받는 사람 빼기·보낼 글.
    ...(publicEdits(record.payload?.edits) ? { edits: publicEdits(record.payload.edits) } : {}),
  };
};

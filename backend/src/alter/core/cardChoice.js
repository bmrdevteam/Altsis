/**
 * 확인 카드에서 사람이 고르는 칸(예: 보드 글·활동의 공개 범위). 도구 입력의 한 칸을 카드가 정한 보기 가운데 하나로 채운다.
 *
 * 2026-12-19: 밖의 AI 앱(MCP)이 만든 글·활동 초안은 비공개로 고정했더니(mcpFixed publish false) 저장한 사람 말고는
 * 아무도 볼 수 없었다(교사 계정으로 올린 편성기 초안을 관리자가 확인하지 못함). 밖의 AI는 여전히 공개 범위를 정하지 못하고,
 * 저장을 누르는 사람이 카드에서 고른다. 기본은 비공개다.
 *
 * 카드 기록(payload.choice)에는 보기마다 넣을 값이 있고, 화면에는 이름만 간다(publicChoice). 누를 때 고른 보기 이름(key)을
 * 받아 기록의 보기와 맞춰 본 뒤 입력에 넣는다(applyCardChoice). 기록에 없는 보기는 카드를 쓰기 전에 거절한다.
 */

import { particle } from "./particle.js";

/** 보드 글·활동의 공개 범위. 보드 화면의 「비공개 초안」·「공개」와 같은 두 가지다. */
export const PUBLISH_CHOICE = Object.freeze({
  field: "publish",
  label: "공개 범위",
  value: "private",
  options: Object.freeze([
    Object.freeze({ key: "private", label: "나만 보기(비공개)", value: false }),
    Object.freeze({ key: "board", label: "보드 구성원 모두(공개, 보드 알림 설정대로 알림)", value: true }),
  ]),
});

/**
 * MCP 제안 도구의 카드에 둘 고르는 칸. MCP가 공개하지 않게 고정한 도구(mcpFixed publish false)는 공개 범위를
 * 사람이 카드에서 고른다. 없으면 null.
 */
export const mcpCardChoice = (tool) => (tool?.mcpFixed?.publish === false ? PUBLISH_CHOICE : null);

/** 화면에 보낼 모양: 보기 이름과 글만(넣을 값은 서버 기록에만). */
export const publicChoice = (choice) =>
  choice && Array.isArray(choice.options) && choice.options.length
    ? {
        field: String(choice.field),
        label: String(choice.label || ""),
        value: String(choice.value || choice.options[0].key),
        options: choice.options.map((one) => ({ key: String(one.key), label: String(one.label) })),
      }
    : null;

/** 고르는 칸이 있는 카드 요약 끝에 붙이는 말. 요약은 도구가 기본값(비공개)으로 썼으므로 바꿀 수 있다고 밝힌다. */
export const choiceNote = (choice) => {
  const shown = publicChoice(choice);
  if (!shown) return "";
  const first = shown.options.find((one) => one.key === shown.value) || shown.options[0];
  return ` ${shown.label}${particle(shown.label, "은/는")} 저장할 때 아래에서 고릅니다(기본: ${first.label}).`;
};

/**
 * 누를 때 고른 보기를 카드 기록의 입력에 넣는다. 고른 것이 없으면 기본 보기. 카드에 고르는 칸이 없으면 기록 그대로.
 * @returns {{ record: object|null } | { error: { ok: false, code: string, message: string } }}
 */
export const applyCardChoice = (record, key) => {
  const choice = record?.payload?.choice;
  if (!choice || !Array.isArray(choice.options)) return { record };
  const wanted = key === undefined || key === null || key === "" ? choice.value : String(key);
  const picked = choice.options.find((one) => one.key === wanted);
  if (!picked) return { error: { ok: false, code: "INVALID", message: `고를 수 없는 ${choice.label || "값"}입니다. 카드에서 다시 골라 주세요.` } };
  if (!record.payload.input || typeof record.payload.input !== "object") return { record };
  return { record: { ...record, payload: { ...record.payload, input: { ...record.payload.input, [choice.field]: picked.value } } } };
};

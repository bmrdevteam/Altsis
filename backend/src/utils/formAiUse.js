/**
 * 활동마다 정하는 AI 사용 범위(AltForm.settings.aiUse). 학생에게 미리 알리고, 「불허」면 학생의 AI를 닫는다.
 *  - level: free 허용, part 일부, none 불허. 정하지 않은 활동에는 값이 없다.
 *  - can·own: 「일부」일 때 써도 되는 곳(정해 둔 것에서 고름)과 스스로 해야 하는 곳(교사가 적음).
 */
export const AI_USE_LEVELS = Object.freeze(["free", "part", "none"]);
export const AI_USE_PLACES = Object.freeze(["search", "ideas", "spelling", "translate"]);
const OWN_MAX = 200;

/** 받은 값을 저장할 모양으로. 모르는 단계면 정하지 않은 것(undefined)으로 둔다. */
export const aiUseOf = (raw) => {
  if (!AI_USE_LEVELS.includes(raw?.level)) return undefined;
  if (raw.level !== "part") return { level: raw.level };
  const picked = Array.isArray(raw.can) ? raw.can : [];
  return { level: "part", can: AI_USE_PLACES.filter((one) => picked.includes(one)), own: String(raw.own ?? "").trim().slice(0, OWN_MAX) };
};

/** 이 활동이 학생에게 AI를 닫았는지. */
export const isAiForbidden = (form) => form?.settings?.aiUse?.level === "none";

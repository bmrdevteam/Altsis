/** 카드에 표로 보일 항목(#706). before가 있으면 바뀌는 항목이다. */
export type AlterConfirmationField = { label: string; value: string; before?: string };
export type AlterConfirmationDetail = {
  title?: string;
  danger?: boolean;
  note?: string;
  fields: AlterConfirmationField[];
};

export type AlterConfirmationCard = {
  id: string;
  stage: string;
  skillId?: string;
  title?: string;
  status?: string;
  expiresAt?: string;
  summary?: string;
  details?: AlterConfirmationDetail[];
  /** 저장 뒤 다시 읽은 결과(#879). failed·error면 "확인 안 됨"과 다시 확인·되돌리기를 보인다. */
  saveCheck?: "ok" | "failed" | "error" | "none";
  /** 쓴 카드가 저장한 화면 범위. 응답이 끊겨 대화 기록으로 결과를 볼 때 화면을 다시 읽게 한다. */
  refresh?: string;
};

/** 저장했지만 다시 읽어 확인되지 않은 카드인지. */
export const saveUnconfirmed = (check: string | null | undefined) => check === "failed" || check === "error";

/** 서버가 준 표 항목 중 그릴 수 있는 것만. 예전 대화의 카드나 모양이 어긋난 값은 글 요약으로 돌아간다. */
export const confirmationDetails = (card: AlterConfirmationCard | null | undefined): AlterConfirmationDetail[] => {
  if (!Array.isArray(card?.details)) return [];
  return card!.details
    .map((group) => ({
      ...group,
      fields: Array.isArray(group?.fields)
        ? group.fields.filter((field) => field && typeof field.label === "string" && typeof field.value === "string")
        : [],
    }))
    .filter((group) => group.fields.length > 0);
};

/** 지우기처럼 되돌릴 수 없는 일이 하나라도 담겼는지. */
export const confirmationIsDanger = (card: AlterConfirmationCard | null | undefined) =>
  confirmationDetails(card).some((group) => group.danger === true);

/** pending cards can be pressed. A spent or expired card cannot run the skill again. */
export const confirmationCardState = (
  card: AlterConfirmationCard | null | undefined,
  now = Date.now()
) => {
  if (!card?.id) return "absent";
  if (card.status === "consumed" || card.status === "cancelled") return card.status;
  const expires = card.expiresAt ? new Date(card.expiresAt).getTime() : 0;
  if (expires && expires <= now) return "expired";
  if (card.stage === "before_apply") return "apply";
  return "pending";
};

/**
 * 확인을 누른 뒤 응답을 기다릴 한도(ms). 넘기면 요청을 끊고 대화 기록으로 결과를 확인한다(#753).
 * 쓰기 도구 카드(일정 지우기 등, 이름이 밑줄)는 몇 초면 끝나고, 스킬 초안은 수십 초 걸린다.
 */
export const confirmationStallMs = (
  card: AlterConfirmationCard | null | undefined,
  action: "proceed" | "cancel" | "apply"
) => {
  if (action !== "proceed") return 20_000;
  const id = String(card?.skillId || "");
  return /_/.test(id) ? 45_000 : 150_000;
};

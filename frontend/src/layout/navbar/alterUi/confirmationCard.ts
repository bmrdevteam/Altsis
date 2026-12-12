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
};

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

/**
 * 예약 제안 카드. 서버가 붙인 id가 있으면 저장·취소를 id로 하고(서버는 대화에 저장된 제안을 쓴다),
 * 대화를 다시 열어도 status로 저장함·취소함이 그대로 보인다.
 */
export type TScheduleProposalStatus = "pending" | "saved" | "dismissed";

export type TScheduleProposal = {
  id?: string;
  status?: TScheduleProposalStatus;
  saved?: boolean;
  action: "create" | "delete";
  title?: string;
  prompt?: string;
  scheduleId?: string;
  timezone?: string;
  trigger?: "time" | "event";
  event?: { types?: string[]; debounceMs?: number; dmOptIn?: boolean };
  schedule?: { kind?: string; time?: string; weekdays?: number[]; onceAt?: string };
};

/** 저장된 메시지의 제안을 카드 상태로. */
export const scheduleProposalState = (value: unknown) => {
  const proposal =
    value && typeof value === "object" && ["create", "delete"].includes((value as TScheduleProposal).action)
      ? (value as TScheduleProposal)
      : null;
  return {
    scheduleProposal: proposal,
    scheduleSaved: proposal?.status === "saved",
    scheduleDismissed: proposal?.status === "dismissed",
  };
};

/** 저장 요청 본문. id가 있으면 제안 내용을 보내지 않는다. */
export const scheduleConfirmBody = (season: string | undefined, proposal: TScheduleProposal) =>
  proposal.id ? { season, proposalId: proposal.id } : { season, proposal };

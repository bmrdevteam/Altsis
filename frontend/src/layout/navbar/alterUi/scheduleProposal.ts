import i18n from "i18n";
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

/**
 * 카드에 쓰는 문구. 삭제 제안은 어느 예약인지 제목으로 보여 주고(예전 대화의 카드에는 제목이 없다),
 * 누르는 버튼과 끝난 뒤의 안내도 "삭제"로 적는다.
 */
export const scheduleCardText = (proposal: TScheduleProposal) => {
  if (proposal.action !== "delete") {
    return { heading: proposal.title || i18n.t("alter:schedule.routine"), line: "", confirm: i18n.t("alter:schedule.save"), done: i18n.t("alter:schedule.saved") };
  }
  const title = String(proposal.title || "").trim();
  return {
    heading: i18n.t("alter:schedule.deleteHeading"),
    line: title ? i18n.t("alter:schedule.deleteNamed", { title }) : i18n.t("alter:schedule.deleteThis"),
    confirm: i18n.t("alter:ui.delete"),
    done: i18n.t("alter:schedule.deleted"),
  };
};

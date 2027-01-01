import { TIssueSettings } from "types/docIssues";

export type TDocTab = "live" | "issued" | "appr";

/** 결재 탭을 여는 주소(`/docs#approvals`). Alter의 화면 바로가기가 쓴다(backend alterAnswerPage.js). */
const APPROVALS_HASH = "#approvals";

/** 알림(state)이나 주소(hash)가 열라고 한 탭. 없으면 undefined */
export const docTabAsked = ({ state, hash }: { state: unknown; hash: string }): TDocTab | undefined =>
  (state as { docTab?: TDocTab } | null)?.docTab || (hash === APPROVALS_HASH ? "appr" : undefined);

/** 알림이 열라고 한 문서: 양식과 학생(사람). 없으면 빈 값 */
export const docAsked = ({ state }: { state: unknown }) => {
  const { docForm, docStudent } = (state || {}) as { docForm?: string; docStudent?: string };
  return { form: docForm, student: docStudent };
};

/**
 * 이 사람에게 열리는 문서 보기.
 * 교직원은 실시간·발급본을 늘 본다(발급 전에 실시간으로 확인해야 한다). 결재는 신청을 받는 양식이거나
 * 할 결재가 있을 때 붙는다 — 결재 목록은 모든 양식의 것이라, 양식만 보고 감추면 남은 결재를 놓친다.
 * 학생·학부모는 양식의 보기 설정을 따르고, 신청을 받는 양식이면 발급본도 본다.
 */
export const docTabsFor = (staff: boolean, settings: TIssueSettings, hasApprovals = false): TDocTab[] => {
  if (staff) return settings.request || hasApprovals ? ["live", "issued", "appr"] : ["live", "issued"];
  const tabs: TDocTab[] = [];
  if (settings.view !== "issued") tabs.push("live");
  if (settings.view !== "live" || settings.request) tabs.push("issued");
  return tabs;
};

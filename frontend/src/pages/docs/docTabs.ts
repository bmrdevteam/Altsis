import { TIssueSettings } from "types/docIssues";

export type TDocTab = "issued" | "live" | "appr";

/**
 * 이 사람에게 열리는 문서 보기.
 * 교직원은 발급본·실시간·결재 모두(발급 전에 실시간으로 확인해야 한다).
 * 학생은 양식의 보기 설정을 따르고, 신청을 받는 양식이면 발급본도 본다.
 */
export const docTabsFor = (staff: boolean, settings: TIssueSettings): TDocTab[] => {
  if (staff) return ["issued", "live", "appr"];
  const tabs: TDocTab[] = [];
  if (settings.view !== "live" || settings.request) tabs.push("issued");
  if (settings.view !== "issued") tabs.push("live");
  return tabs.length ? tabs : ["live"];
};

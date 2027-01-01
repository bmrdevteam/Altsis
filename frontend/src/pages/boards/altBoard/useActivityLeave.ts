import { useRef } from "react";
import useLeaveGuard, { leaveMessage, leavesTab, type TPlace } from "hooks/useLeaveGuard";
import { BOARD_TAB, boardTabOfHash } from "utils/boardTabs";
import { isActivityListUrl } from "./activityHistory";

const searchOf = (to: any): string =>
  typeof to === "string" ? (to.includes("?") ? to.slice(to.indexOf("?")).split("#")[0] : "") : to?.search ?? "";
const onActivities = (hash: string) => !hash || boardTabOfHash(hash) === BOARD_TAB.activities;

/**
 * 활동 상세 화면(양식 수정·기록)을 떠나는 이동인가.
 * 활동 목록으로 가는 것은 경로도 탭도 그대로이고 ?form=·?sheet=만 사라지므로 따로 본다(#2583).
 * 다른 탭으로 옮긴 뒤 남은 파라미터를 치우는 것은 이미 물은 뒤라 세지 않는다.
 */
export const leavesActivity = (to: any, from: TPlace = window.location) =>
  leavesTab(to, from) ||
  (onActivities(from.hash) &&
    !isActivityListUrl(new URLSearchParams(from.search)) &&
    isActivityListUrl(new URLSearchParams(searchOf(to))));

/** 활동 상세 화면의 나가기 확인. 화면의 단추로 나갈 때와 뒤로 가기를 함께 맡아 두 번 묻지 않게 한다. */
export default function useActivityLeave(isDirty: () => boolean, onBack: () => void) {
  /** 이미 나가기로 했다 */
  const leaving = useRef(false);
  useLeaveGuard(() => !leaving.current && isDirty(), true, undefined, leavesActivity);

  const confirmLeave = () => !isDirty() || window.confirm(leaveMessage());
  /** 묻지 않고 나간다(이미 물었거나 지운 뒤) */
  const exit = () => {
    leaving.current = true;
    onBack();
  };
  return { confirmLeave, exit, leave: () => void (confirmLeave() && exit()) };
}

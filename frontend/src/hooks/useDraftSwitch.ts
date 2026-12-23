import { useState } from "react";
import useLeaveGuard, { LEAVE_MESSAGE, leavesTab } from "./useLeaveGuard";

/**
 * 설정 화면의 쓰는 칸(새로 쓰기·고치기)이 쓰던 글을 묻지 않고 버리지 않게 한다(#2649 #2650 #2666).
 * 예약·기억·스킬 화면이 같은 모양이라, 다른 항목의 「고치기」를 누르거나 다른 탭으로 가면 쓰던 글이 말없이 사라졌다.
 * draft는 지금 칸 값, settle로 정한 값(칸을 연 때·저장한 뒤)과 다르면 쓰던 글이 있는 것이다.
 */
export default function useDraftSwitch(draft: unknown) {
  const [base, setBase] = useState(() => JSON.stringify(draft));
  const dirty = JSON.stringify(draft) !== base;
  useLeaveGuard(() => dirty, true, LEAVE_MESSAGE, leavesTab);
  return {
    dirty,
    /** 칸을 다른 값으로 바꾸기 전에 부른다. 쓰던 글이 있으면 묻고, 그대로 두기로 하면 false. */
    canReplace: () => !dirty || window.confirm(LEAVE_MESSAGE),
    /** 칸을 연 값으로 정한다(고치기 시작·저장·비우기 뒤). */
    settle: (next: unknown) => setBase(JSON.stringify(next)),
  };
}

import useLeaveGuard from "../../hooks/useLeaveGuard";
import useEditorStore from "../store/useEditorStore";

/**
 * 양식 편집기에서 저장하지 않은 변경이 있을 때 나가기 전에 묻는다.
 * 자세한 동작은 hooks/useLeaveGuard 참고.
 */
export default function useUnsavedChangesGuard(enabled: boolean) {
  useLeaveGuard(() => useEditorStore.getState().getIsDirty(), enabled);
}

/**
 * Alter 입력 칸의 커서. 창을 열면(닫아도 마운트된 채라 autoFocus로는 안 된다) 바로 쓸 수 있게 커서를 둔다.
 * 손가락으로 쓰는 기기에서는 키보드가 대화를 가려 저절로 두지 않는다.
 */
import { useCallback, useEffect, useState } from "react";
import { canAutoFocusInput } from "utils/touchInput";

export const useComposerFocus = (isOpen: boolean) => {
  /** 바뀌면 입력 칸(ChatInputBar focusNonce)이 커서를 받는다 */
  const [composerFocusNonce, setComposerFocusNonce] = useState(0);
  const focusComposer = useCallback(() => {
    if (canAutoFocusInput()) setComposerFocusNonce((n) => n + 1);
  }, []);
  useEffect(() => {
    if (isOpen) focusComposer();
  }, [isOpen, focusComposer]);
  return { composerFocusNonce, setComposerFocusNonce, focusComposer };
};

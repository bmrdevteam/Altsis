import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { isSourceMode, TEditorMode } from "components/editorModes/editorModes";
import { useAppNavigate } from "hooks/useAppNavigate";
import type { TDocStart } from "./docStart";

/**
 * 새 문서를 쓰는 중에 같은 화면을 다른 모드로 다시 열면(Alter가 발표·시트·홈페이지 초안을 채우러 올 때) 그 모드로 바꾼다.
 * 쓰던 글은 제 모드에 남아 탭으로 돌아갈 수 있다.
 */
const useAskedMode = (enabled: boolean, show: (mode: TEditorMode) => unknown) => {
  const { pathname, search, state } = useLocation();
  const navigate = useAppNavigate();
  const seen = useRef(state);
  useEffect(() => {
    if (state === seen.current) return;
    seen.current = state;
    const mode = (state as TDocStart | null)?.importedMode;
    if (!enabled || !isSourceMode(mode)) return;
    navigate(pathname + search, { replace: true, state: null });
    void show(mode);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
};

export default useAskedMode;

import { useEffect } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import {
  BOARD_TAB,
  boardTabPath,
  isLegacyActivityHash,
} from "utils/boardTabs";

type Options = {
  /** 다른 화면에 끼운 보드면 주소를 건드리지 않는다 */
  embedded: boolean;
  boardId: string;
};

/**
 * 보드 화면의 주소를 활동 탭 주소로 맞추는 두 규칙(보드 화면에서만).
 * - 옛 해시 `#양식`·`#기록`은 활동 탭으로 넘긴다(`?sheet=` 등 파라미터는 그대로).
 * - 양식·시트·결재 딥링크(`?form=` `?sheet=` `?approval=` `?row=` `?edit=`)는 활동 탭에서만
 *   쓰이므로, 해시 없이 들어오면 활동 탭 해시를 붙인다.
 */
export const useBoardActivityHash = ({ embedded, boardId }: Options) => {
  const location = useLocation();
  const navigate = useAppNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    if (embedded) return;
    const hash = decodeURIComponent(location.hash.replace("#", ""));
    if (isLegacyActivityHash(hash)) {
      navigate(boardTabPath(boardId, BOARD_TAB.activities, location.search), {
        replace: true,
      });
    }
  }, [location.hash, location.search, embedded, boardId, navigate]);

  useEffect(() => {
    if (embedded) return;
    const hasActivityDeepLink =
      searchParams.has("form") ||
      searchParams.has("sheet") ||
      searchParams.has("approval") ||
      searchParams.has("row") ||
      searchParams.has("edit");
    if (!hasActivityDeepLink) return;
    const hash = decodeURIComponent(location.hash.replace("#", ""));
    if (hash) return;
    navigate(
      `${location.pathname}${location.search}#${BOARD_TAB.activities}`,
      { replace: true }
    );
  }, [
    embedded,
    searchParams,
    location.hash,
    location.pathname,
    location.search,
    navigate,
  ]);
};

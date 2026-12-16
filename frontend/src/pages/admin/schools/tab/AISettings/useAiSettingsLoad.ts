import { useEffect } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

/**
 * 학교 AI 탭 설정을 읽는다: 처음 열 때(로딩 표시)와, Alter가 학교 AI 권한·스킬 자료 카드를
 * 반영해 refresh "school"을 보낼 때(manage_school_ai) 다시.
 */
export const useAiSettingsLoad = (
  reload: () => Promise<void>,
  setLoading: (loading: boolean) => void,
  deps: unknown[]
) => {
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        await reload();
      } catch (err) {
        if (!cancelled) ALERT_ERROR(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    const stopListening = onAlterRefresh("school", () => {
      reload().catch(() => {});
    });
    return () => {
      cancelled = true;
      stopListening();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
};

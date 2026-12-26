import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

export type TLibraryPanel = { kind: "list" } | { kind: "view"; itemId: string } | { kind: "compose"; itemId?: string };

export const panelFromParams = (params: URLSearchParams): TLibraryPanel => {
  const itemId = params.get("item") || undefined;
  const edit = params.get("edit");
  if (edit === "new") return { kind: "compose" };
  if (itemId) return edit ? { kind: "compose", itemId } : { kind: "view", itemId };
  return { kind: "list" };
};

export const paramsOfPanel = (panel: TLibraryPanel): Record<string, string> => {
  if (panel.kind === "view") return { item: panel.itemId };
  if (panel.kind === "compose") return panel.itemId ? { item: panel.itemId, edit: "1" } : { edit: "new" };
  return {};
};

/**
 * 어느 화면(목록·보기·수정)인지를 주소에 둔다: `?item=<id>`, `&edit=1`, `?edit=new`.
 * 새로고침해도 그 항목이 열리고, 브라우저의 뒤로가 라이브러리를 떠나지 않고 목록으로 간다.
 *
 * 브라우저 뒤로는 막을 수 없으므로, 쓰던 글이 있을 때 뒤로 가면 화면을 그대로 두고 묻는다. 남겠다고 하면 주소를 되돌린다.
 */
export const useLibraryPanel = () => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [panel, setPanel] = useState<TLibraryPanel>(() => panelFromParams(params));
  /** 수정 화면이 넣어 두는 「떠나도 되는가」. */
  const leaveRef = useRef<(() => boolean) | null>(null);
  const address = params.toString();

  useEffect(() => {
    const next = panelFromParams(new URLSearchParams(address));
    if (JSON.stringify(next) === JSON.stringify(panel)) return;
    if (panel.kind === "compose" && leaveRef.current && !leaveRef.current()) {
      navigate(1);
      return;
    }
    setPanel(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  /** replace: 저장한 뒤처럼, 뒤로 갔을 때 지금 화면이 다시 나오면 안 될 때. */
  const go = useCallback((next: TLibraryPanel, options?: { replace?: boolean }) => setParams(paramsOfPanel(next), options), [setParams]);

  return { panel, go, leaveRef };
};

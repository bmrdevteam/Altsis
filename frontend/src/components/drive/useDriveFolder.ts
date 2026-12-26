/** 폴더 하나의 목록을 읽는다. 늦게 온 앞선 답이 지금 목록을 덮지 않게 한다. */
import { useCallback, useEffect, useRef, useState } from "react";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem, TDriveSpace, TDriveStep } from "types/drive";
import { TDrivePrefs } from "./driveView";

type TFolder = { space: TDriveSpace; path: TDriveStep[]; items: TDriveItem[]; nextCursor: string | null };
/** gone: 없거나 볼 수 없다. failed: 다른 까닭으로 읽지 못했다. */
export type TFolderState = "loading" | "ready" | "gone" | "failed";

const useDriveFolder = (space: string, folder: string, { sort, order }: Pick<TDrivePrefs, "sort" | "order">) => {
  const [data, setData] = useState<TFolder | null>(null);
  const [state, setState] = useState<TFolderState>("loading");
  const request = useRef(0);

  const read = useCallback(
    async (cursor?: string) => {
      const mine = ++request.current;
      try {
        const page = await DriveAPI.RItems({ space, parent: folder || null, sort, order, cursor });
        if (mine !== request.current) return;
        setData((current) => (cursor && current ? { ...page, items: [...current.items, ...page.items] } : page));
        setState("ready");
      } catch (err) {
        if (mine !== request.current) return;
        setState((err as { response?: { status?: number } })?.response?.status === 404 ? "gone" : "failed");
      }
    },
    [space, folder, sort, order],
  );

  useEffect(() => {
    setState("loading");
    read();
    return () => {
      request.current += 1;
    };
  }, [read]);

  // 다른 자리로 옮긴 뒤에 앞 자리의 목록이 잠깐 보이지 않게 한다. 정렬만 바꾼 동안에는 그대로 둔다.
  useEffect(() => setData(null), [space, folder]);

  const reload = useCallback(() => read(), [read]);
  const more = useCallback(() => data?.nextCursor && read(data.nextCursor), [read, data?.nextCursor]);
  return { data, state, reload, more };
};

export default useDriveFolder;

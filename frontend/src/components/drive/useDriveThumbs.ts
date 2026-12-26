/** 그림 보기에 쓰는 작은 그림들을 한꺼번에 받는다. 받은 것은 버전이 바뀔 때까지 다시 받지 않는다. */
import { useEffect, useMemo, useState } from "react";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem } from "types/drive";

/** 서버가 한 번에 주는 수(limits.js pageSize) */
const AT_ONCE = 100;
const keyOf = ({ id, version }: TDriveItem) => `${id}:${version}`;

/** @param items 보이는 자료. 없으면 받지 않는다 */
const useDriveThumbs = (space: string, folder: string, items: TDriveItem[] | undefined): Record<string, string> => {
  const [held, setHeld] = useState<Record<string, string>>({});
  const wanted = useMemo(() => (items ?? []).filter((item) => item.thumb), [items]);

  useEffect(() => {
    const missing = wanted.filter((item) => !held[keyOf(item)]).slice(0, AT_ONCE);
    if (!missing.length) return undefined;
    let live = true;
    DriveAPI.RThumbs({ space, parent: folder || null }, missing.map(({ id }) => id))
      .then((thumbs) => {
        // 답에 없는 것은 그사이 바뀐 것이다. 빈 글로 적어 다시 묻지 않는다.
        if (live) setHeld((now) => ({ ...now, ...Object.fromEntries(missing.map((item) => [keyOf(item), thumbs[item.id] ?? " "])) }));
      })
      .catch((error) => console.warn("DRIVE_THUMB", error));
    return () => {
      live = false;
    };
  }, [space, folder, wanted, held]);

  return useMemo(
    () => Object.fromEntries(wanted.flatMap((item) => (held[keyOf(item)]?.trim() ? [[item.id, held[keyOf(item)]]] : []))),
    [wanted, held],
  );
};

export default useDriveThumbs;

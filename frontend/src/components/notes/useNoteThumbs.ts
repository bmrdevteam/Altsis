/** 메모지에 붙인 그림의 작은 그림. 드라이브는 폴더마다 주므로 폴더별로 묶어 받는다. */
import { useEffect, useState } from "react";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem } from "types/drive";
import { TNote } from "types/note";

/** 서버가 한 번에 주는 수(limits.js pageSize) */
const AT_ONCE = 100;
const keyOf = ({ id, version }: TDriveItem) => `${id}:${version}`;

const useNoteThumbs = (notes: TNote[]): ((item: TDriveItem) => string | undefined) => {
  // 받지 못한 것은 빈 글로 적어 다시 묻지 않는다.
  const [held, setHeld] = useState<Record<string, string>>({});

  useEffect(() => {
    const missing = notes.flatMap(({ files }) => files).filter((item) => item.thumb && held[keyOf(item)] === undefined);
    if (!missing.length) return undefined;
    let live = true;
    const parent = missing[0].parent;
    const some = missing.filter((item) => item.parent === parent).slice(0, AT_ONCE);
    DriveAPI.RThumbs({ space: "me", parent }, some.map(({ id }) => id))
      .catch((error): Record<string, string> => {
        console.warn("NOTE_THUMB", error);
        return {};
      })
      .then((thumbs) => {
        if (live) setHeld((now) => ({ ...now, ...Object.fromEntries(some.map((item) => [keyOf(item), thumbs[item.id] ?? ""])) }));
      });
    return () => {
      live = false;
    };
  }, [notes, held]);

  return (item) => held[keyOf(item)] || undefined;
};

export default useNoteThumbs;

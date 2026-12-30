import { RefObject, useEffect, useMemo, useRef } from "react";
import draftPictures from "components/deck/draftPictures";
import { pictureFile, readPicture } from "components/deck/picture";
import { takesDraft, TSourceMode } from "components/editorModes/editorModes";
import type { TSourceHandle } from "components/editorModes/SourceEditor";
import siteAlter from "components/sitePage/siteAlter";
import { useAlterOptional } from "contexts/alterContext";
import type { TOpenSource, TOpenSourceHandle } from "contexts/openSource";
import usePictureAPI from "hooks/usePictureAPI";

type Params = {
  mode: TSourceMode;
  editor: RefObject<TSourceHandle>;
  /** 칸 이름 */
  label: string;
  /** 고치는 칸의 겉. 여기를 누르면 이 칸을 쓰는 것으로 본다. 창에서 고치면(없으면) 여는 때부터 쓰는 칸이다. */
  box?: RefObject<HTMLElement>;
};

/** 머리의 Alter 단추와 대화 창. 여기를 눌러도 쓰던 칸을 떠난 것이 아니다. */
const ALTER = "[data-alter-skip]";

/** 활동 양식의 발표·시트·홈페이지 칸을 고치는 동안 Alter가 그 칸을 읽고 초안을 넣게 한다. */
const useFieldAlter = ({ mode, editor, label, box }: Params) => {
  const register = useAlterOptional()?.registerOpenSource;
  const { RPicture } = usePictureAPI();
  const source = useMemo((): Omit<TOpenSource, "label"> | null => {
    if (!takesDraft(mode)) return null;
    if (mode === "slides")
      return {
        skill: "deck-draft",
        page: {
          getDeckView: () => editor.current?.deckView?.() ?? null,
          applyDeckDraft: async (draft) => {
            const found = await draftPictures(draft, async (id) => readPicture(pictureFile(id, await RPicture(id))));
            return (await editor.current?.insertDraft?.(draft, found)) ?? null;
          },
        },
      };
    if (mode === "site") return { skill: "site-draft", page: siteAlter(() => editor.current, RPicture) };
    return {
      skill: "sheet-draft",
      page: {
        getSheetView: () => editor.current?.view?.() ?? null,
        applySheetDraft: async (draft) => (await editor.current?.insertSheetDraft?.(draft)) ?? null,
      },
    };
  }, [mode, editor, RPicture]);

  const handle = useRef<TOpenSourceHandle | null>(null);
  useEffect(() => {
    if (!register || !source) return undefined;
    const held = register({ ...source, label });
    handle.current = held;
    if (!box) held.focus(true);
    return held.leave;
  }, [register, source, label, box]);

  useEffect(() => {
    if (!box || !source) return undefined;
    const follow = ({ target }: Event) => {
      // 화면 밖(body)에 띄운 Alter의 메뉴와 확인 창도 Alter다
      if (!(target instanceof Element) || target.closest(ALTER) || !box.current?.closest("body > *")?.contains(target)) return;
      handle.current?.focus(box.current.contains(target));
    };
    document.addEventListener("pointerdown", follow, true);
    document.addEventListener("focusin", follow);
    return () => {
      document.removeEventListener("pointerdown", follow, true);
      document.removeEventListener("focusin", follow);
    };
  }, [box, source]);
};

export default useFieldAlter;

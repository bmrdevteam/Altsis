import { useEffect, useRef } from "react";
import { TAlterPageContext, useAlterOptional } from "contexts/alterContext";
import draftPictures from "components/deck/draftPictures";
import { pictureFile, readPicture, TPicture } from "components/deck/picture";
import openedEditor from "components/editorModes/openedEditor";
import siteAlter from "components/sitePage/siteAlter";
import { documentFields } from "hooks/useRegisterAlterDocument";
import usePictureAPI from "hooks/usePictureAPI";
import { ALTER_CHAT_SNAPSHOT_LIMITS, clipText, finalizeChatSnapshot } from "utils/alterChatSnapshot";
import type { TSourceMode } from "components/editorModes/editorModes";
import type { TSourceHandle } from "components/editorModes/SourceEditor";

type Props = {
  /** 고치는 칸 */
  modes: {
    /** 원본이 파일인 모드. 아니면 null(알리지 않는다) */
    source: TSourceMode | null;
    editor: { readonly current: TSourceHandle | null };
    /** 고칠 때마다 오르는 수 */
    edits: { readonly current: number };
    /** 원본에 쓰인 글. 읽지 못하면 null */
    plainText: () => Promise<string | null>;
    /** 저장하지 않은 것이 있는가(글쓰기 화면) */
    hasUnsaved?: () => boolean;
  };
  boardId?: string;
  boardName?: string;
  /** Alter에 보이는 화면 이름 */
  label: string;
  title: string;
  setTitle: (title: string) => void;
};

/** 모드마다 Alter가 아는 화면 종류와 먼저 권할 스킬 */
const SCREENS: Record<string, Pick<TAlterPageContext, "pageType" | "suggestedSkills">> = {
  slides: { pageType: "deck", suggestedSkills: ["deck-draft", "image-draft", "chat"] },
  sheet: { pageType: "spreadsheet", suggestedSkills: ["sheet-draft", "chat"] },
  hwp: { pageType: "docs", suggestedSkills: ["document-review", "chat"] },
  site: { pageType: "site", suggestedSkills: ["site-draft", "document-review", "chat"] },
};

/** 고치는 동안 Alter가 읽을 글을 다시 뽑는 틈 */
const READ_DELAY = 1200;

/**
 * 시트·발표·한글·홈페이지를 고치는 동안 Alter에 화면을 알린다. 모두 글을 읽을 수 있고, 한글 말고는 초안도 넣는다.
 * Alter는 글을 기다리지 않고 읽으므로, 패널이 열려 있는 동안 고친 것이 멎으면 글을 뽑아 둔다.
 */
const useSourceAlter = ({ modes, boardId, boardName, label, title, setTitle }: Props) => {
  const alter = useAlterOptional();
  const register = alter?.registerPageContext;
  const { RPicture } = usePictureAPI();
  const { source, edits } = modes;
  const latest = useRef({ modes, title, setTitle });
  latest.current = { modes, title, setTitle };
  const text = useRef("");

  const watching = !!alter?.isOpen && !!source;
  useEffect(() => {
    if (!watching) return;
    let gone = false;
    const read = async () => {
      const { editor, plainText } = latest.current.modes;
      // 열린 발표는 물을 때 바로 읽는다. 여기서 읽으면 치던 글이 끊긴다.
      if (editor.current?.text) return;
      const now = await plainText();
      if (!gone && now !== null) text.current = now;
    };
    read().catch(console.error);
    let seen = edits.current;
    const timer = window.setInterval(() => {
      if (seen === edits.current) return;
      seen = edits.current;
      read().catch(console.error);
    }, READ_DELAY);
    return () => {
      gone = true;
      window.clearInterval(timer);
    };
  }, [watching, source, edits]);

  useEffect(() => {
    if (!register || !source) return;
    text.current = "";
    /** 열린 발표는 바로 읽는다. 나머지는 뽑아 둔 글 */
    const now = () => {
      const open = latest.current.modes.editor.current?.text?.();
      return open === undefined ? text.current : open.trim();
    };
    const document = () => ({ title: latest.current.title, content: now() });
    const context: TAlterPageContext = {
      ...SCREENS[source],
      label,
      boardId,
      boardName,
      getChatSnapshot: (opts) => {
        const { title: name, content } = document();
        return finalizeChatSnapshot(
          {
            summary: label,
            items: [{ title: name || label, fields: documentFields(clipText(content, ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS), "") }],
            totalCount: 1,
            isPartial: content.length > ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS,
          },
          { dataExpand: opts?.dataExpand }
        );
      },
      getReviewDocument: () => ({ ...document(), fieldNames: [] }),
    };
    context.holdsUnsaved = async () => {
      const { hasUnsaved, plainText } = latest.current.modes;
      return !!hasUnsaved?.() && !!(await plainText())?.trim();
    };
    /** 제목이 비어 있으면 초안의 제목을 쓴다. 되돌리면 그 제목도 뺀다(다음에 넣은 초안이 앞 초안의 제목을 달았다). */
    const nameIt = <T extends { undo: () => boolean }>(placed: T | null, name: string): T | null => {
      if (!placed || latest.current.title.trim()) return placed;
      latest.current.setTitle(name);
      return {
        ...placed,
        undo: () => {
          const undone = placed.undo();
          if (undone && latest.current.title === name) latest.current.setTitle("");
          return undone;
        },
      };
    };
    if (source === "slides") {
      context.getDeckView = () => latest.current.modes.editor.current?.deckView?.() ?? null;
      context.applyDeckDraft = async (draft) => {
        const found = await draftPictures(draft, async (id): Promise<TPicture> => readPicture(pictureFile(id, await RPicture(id))));
        const placed = (await (await openedEditor(latest.current.modes.editor))?.insertDraft?.(draft, found)) ?? null;
        return nameIt(placed, draft.title);
      };
      context.insertImage = async (file) => (await (await openedEditor(latest.current.modes.editor))?.insertPicture?.(file)) ?? false;
    }
    if (source === "sheet") {
      context.getSheetView = () => latest.current.modes.editor.current?.view?.() ?? null;
      context.applySheetDraft = async (draft) => {
        const placed = (await (await openedEditor(latest.current.modes.editor))?.insertSheetDraft?.(draft)) ?? null;
        return nameIt(placed, draft.title);
      };
    }
    if (source === "site") {
      const site = siteAlter(() => latest.current.modes.editor.current, RPicture);
      context.getSiteView = site.getSiteView;
      context.applySiteDraft = async (draft) => {
        await openedEditor(latest.current.modes.editor);
        return nameIt(await site.applySiteDraft(draft), draft.title);
      };
    }
    return register(context);
  }, [register, source, boardId, boardName, label, RPicture]);
};

export default useSourceAlter;

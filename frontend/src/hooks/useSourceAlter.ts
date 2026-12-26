import { useEffect, useRef } from "react";
import { TAlterPageContext, useAlterOptional } from "contexts/alterContext";
import type { TDeckDraft } from "components/deck/deckBundle";
import { pictureFile, readPicture, TPicture } from "components/deck/picture";
import { siteWords } from "components/sitePage/sitePage";
import { readSite } from "components/sitePage/readSite";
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
  slides: { pageType: "deck", suggestedSkills: ["deck-draft", "chat"] },
  sheet: { pageType: "spreadsheet", suggestedSkills: ["sheet-draft", "chat"] },
  site: { pageType: "site", suggestedSkills: ["site-draft", "document-review", "chat"] },
};

/** 초안이 쓰는 찾은 그림들. 이 발표에 있던 그림(item:…)은 발표가 안다. */
const picturesOf = ({ pages, edits }: TDeckDraft) =>
  [...pages, ...(edits?.ops ?? [])].flatMap(({ picture }) => (picture && !picture.startsWith("item:") ? [picture] : []));

/** 고치는 동안 Alter가 읽을 글을 다시 뽑는 틈 */
const READ_DELAY = 1200;

/**
 * 시트·발표·홈페이지를 고치는 동안 Alter에 화면을 알린다. 세 모드 모두 글을 읽을 수 있고, 초안을 넣는다.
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
    /** 제목이 비어 있으면 초안의 제목을 쓴다. */
    const nameIt = (placed: unknown, name: string) => {
      if (placed && !latest.current.title.trim()) latest.current.setTitle(name);
    };
    if (source === "slides") {
      context.getDeckView = () => latest.current.modes.editor.current?.deckView?.() ?? null;
      context.applyDeckDraft = async (draft) => {
        const found = new Map<string, TPicture>();
        // 받지 못한 그림이 있어도 글은 넣는다. 그 쪽은 그림 없이 만든다.
        await Promise.all(
          picturesOf(draft).map(async (id) => {
            try {
              found.set(id, await readPicture(pictureFile(id, await RPicture(id))));
            } catch (error) {
              console.error(error);
            }
          })
        );
        const placed = (await latest.current.modes.editor.current?.insertDraft?.(draft, found)) ?? null;
        nameIt(placed, draft.title);
        return placed;
      };
    }
    if (source === "sheet") {
      context.getSheetView = () => latest.current.modes.editor.current?.view?.() ?? null;
      context.applySheetDraft = async (draft) => {
        const placed = (await latest.current.modes.editor.current?.insertSheetDraft?.(draft)) ?? null;
        nameIt(placed, draft.title);
        return placed;
      };
    }
    if (source === "site") {
      context.getSiteView = () => {
        const html = latest.current.modes.editor.current?.html?.();
        return html === undefined ? null : readSite(html, siteWords());
      };
      context.applySiteDraft = async (draft) => {
        // 그림틀은 초안을 넣을 때만 받는다. 받는 동안 고친 것도 담기게 그 뒤에 읽는다.
        const { drawDraft } = await import("components/samples/siteDraft");
        const editor = latest.current.modes.editor.current;
        const html = editor?.html?.();
        const drawn = html === undefined ? null : drawDraft(html, draft);
        const undo = drawn && editor?.rewrite?.(drawn.html);
        if (!drawn || !undo) return null;
        nameIt(true, draft.title);
        return { count: drawn.count, missed: drawn.missed, undo };
      };
    }
    return register(context);
  }, [register, source, boardId, boardName, label, RPicture]);
};

export default useSourceAlter;

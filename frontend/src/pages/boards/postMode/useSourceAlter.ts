import { useEffect, useRef } from "react";
import { TAlterPageContext, useAlterOptional } from "contexts/alterContext";
import { pictureFile, readPicture, TPicture } from "components/deck/picture";
import { documentFields } from "hooks/useRegisterAlterDocument";
import usePictureAPI from "hooks/usePictureAPI";
import { ALTER_CHAT_SNAPSHOT_LIMITS, clipText, finalizeChatSnapshot } from "utils/alterChatSnapshot";
import type usePostMode from "./usePostMode";

type Props = {
  modes: ReturnType<typeof usePostMode>;
  boardId?: string;
  boardName?: string;
  /** Alter에 보이는 화면 이름 */
  label: string;
  title: string;
  setTitle: (title: string) => void;
};

/** 고치는 동안 Alter가 읽을 글을 다시 뽑는 틈 */
const READ_DELAY = 1200;

/**
 * 시트·발표·홈페이지를 고치는 동안 Alter에 화면을 알린다. 세 모드 모두 글을 읽고 점검할 수 있고, 발표에는 초안을 넣는다.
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
    if (!register || !source || !boardId) return;
    text.current = "";
    /** 열린 발표는 바로 읽는다. 나머지는 뽑아 둔 글 */
    const now = () => {
      const open = latest.current.modes.editor.current?.text?.();
      return open === undefined ? text.current : open.trim();
    };
    const document = () => ({ title: latest.current.title, content: now() });
    const context: TAlterPageContext = {
      pageType: source === "slides" ? "deck" : "docs",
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
      suggestedSkills: source === "slides" ? ["deck-draft", "chat"] : ["document-review", "chat"],
    };
    if (source === "slides") {
      context.applyDeckDraft = async (draft) => {
        const found = new Map<string, TPicture>();
        // 받지 못한 그림이 있어도 글은 넣는다. 그 쪽은 그림 없이 만든다.
        await Promise.all(
          draft.pages.map(async ({ picture: id }) => {
            if (!id) return;
            try {
              found.set(id, await readPicture(pictureFile(id, await RPicture(id))));
            } catch (error) {
              console.error(error);
            }
          })
        );
        const placed = (await latest.current.modes.editor.current?.insertDraft?.(draft, found)) ?? null;
        if (placed && !latest.current.title.trim()) latest.current.setTitle(draft.title);
        return placed;
      };
    }
    return register(context);
  }, [register, source, boardId, boardName, label, RPicture]);
};

export default useSourceAlter;

/**
 * 화면 가득 연 파일을 Alter에 알린다. 고치는 화면이면 Alter의 초안을 편집기에 넣을 수 있고, 저장은 사람이 한다.
 * 문서·글과 시트·발표·홈페이지 모두 글쓰기 화면과 같은 길(useRegisterAlterDocument·useSourceAlter)을 쓴다.
 */
import { RefObject, useCallback, useMemo } from "react";
import i18n from "i18n";
import { isSourceMode } from "components/editorModes/editorModes";
import { SOURCES } from "components/editorModes/sources";
import useRegisterAlterDocument, { documentFields } from "hooks/useRegisterAlterDocument";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import useSourceAlter from "hooks/useSourceAlter";
import { ALTER_CHAT_SNAPSHOT_LIMITS, clipText, finalizeChatSnapshot } from "utils/alterChatSnapshot";
import type { TFileMode } from "../driveKinds";
import type { TContent } from "./fileContent";
import type { TFileHandle } from "./FileEditor";

const labelOf = (name: string) => i18n.t("boards:drive.file.alterPlace", { name });
/** 파일 이름은 초안이 바꾸지 않는다 */
const keepName = () => {};

export const textOfContent = (mode: TFileMode, content: TContent): string =>
  isSourceMode(mode) ? SOURCES[mode].toText(content) : (content as string);

type EditArgs = { name: string; mode: TFileMode; editor: RefObject<TFileHandle>; edits: { readonly current: number } };

export const useEditAlter = ({ name, mode, editor, edits }: EditArgs) => {
  const label = labelOf(name);
  const title = name.replace(/\.[^.]+$/, "");
  const source = isSourceMode(mode) ? mode : null;
  useRegisterAlterDocument({
    enabled: !source,
    label,
    place: label,
    getDocument: () => ({ title, content: editor.current?.text?.() ?? "" }),
    setTitle: keepName,
    setContent: (content) => editor.current?.write?.(content),
  });
  const plainText = useCallback(async () => (editor.current ? textOfContent(mode, await editor.current.read()) : null), [editor, mode]);
  const modes = useMemo(
    () => ({
      source,
      edits,
      plainText,
      editor: {
        get current() {
          return editor.current?.source?.() ?? null;
        },
      },
    }),
    [source, edits, plainText, editor],
  );
  useSourceAlter({ modes, label, title, setTitle: keepName });
};

/** 보기만 하는 파일은 글만 읽는다. */
export const useViewAlter = (name: string, text: () => string) => {
  const label = labelOf(name);
  useRegisterAlterSnapshot({
    pageType: "docs",
    label,
    getChatSnapshot: (opts) => {
      const content = text();
      return finalizeChatSnapshot(
        {
          summary: label,
          items: [{ title: name, fields: documentFields(clipText(content, ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS), "") }],
          totalCount: 1,
          isPartial: content.length > ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS,
        },
        { dataExpand: opts?.dataExpand },
      );
    },
  });
};

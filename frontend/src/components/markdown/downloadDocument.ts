/**
 * 편집기 문서를 Word 파일(.docx)로 내려받는다.
 * 블록은 편집기 문서에서 만들고(exportBlocks.ts), 파일은 서버가 만든다(POST /api/files/document-export).
 * 서버는 저장하지 않고 바꿔 주기만 한다.
 */
import i18n from "i18n";
import { messageFromBody } from "hooks/_message";
import type { Editor } from "@tiptap/core";
import { documentToBlocks } from "./exportBlocks";
import { dropEditorTrailingParagraph } from "./serializeEditorMarkdown";

const ENDPOINT = () =>
  `${process.env.REACT_APP_SERVER_URL}/api/files/document-export`;

/** 응답 머리글에서 파일 이름을 읽는다(UTF-8 이름이 있으면 그것). */
export const filenameFromDisposition = (header: string | null): string => {
  const utf8 = header?.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      return "";
    }
  }
  return header?.match(/filename="([^"]+)"/i)?.[1] ?? "";
};

export const saveBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * @throws 사용자에게 보일 한국어 문장을 담은 Error
 */
export const downloadDocumentAsWord = async (
  editor: Editor,
  title = ""
): Promise<void> => {
  const blocks = documentToBlocks(
    dropEditorTrailingParagraph(editor.state.doc)
  );
  let res: Response;
  try {
    res = await fetch(ENDPOINT(), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blocks, title }),
    });
  } catch {
    throw new Error(i18n.t("editor:word.unreachable"));
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(messageFromBody(data, i18n.t("editor:word.failed"), res.status));
  }
  const name =
    filenameFromDisposition(res.headers.get("Content-Disposition")) ||
    `${title.trim() || i18n.t("editor:word.defaultName")}.docx`;
  saveBlob(await res.blob(), name);
};

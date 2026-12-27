import { useEffect, useRef } from "react";
import { useAlter } from "contexts/alterContext";
import { normalizeDocumentDraftContent } from "utils/documentDraftMarkdown";
import { announceExternalEdit } from "components/markdown/extensions/externalEditReview";
import { getSharedSelectionText } from "components/markdown/extensions/selectionShare";
import {
  ALTER_CHAT_SNAPSHOT_LIMITS,
  clipText,
  finalizeChatSnapshot,
} from "utils/alterChatSnapshot";

type Params = {
  enabled?: boolean;
  label?: string;
  /** Alter가 읽는 자리의 이름. 없으면 보드 문서로 적는다 */
  place?: string;
  boardId?: string;
  boardName?: string;
  getDocument: () => { title: string; content: string };
  setTitle: (title: string) => void;
  setContent: (content: string) => void;
};

/** 사용자가 고른 글을 싣는 칸 이름. 이름만 보고도 무엇인지 알 수 있어야 한다(서버는 칸 이름과 값만 넘긴다). */
export const SELECTED_FIELD = "사용자가 본문에서 고른 부분";

/**
 * 화면 문맥에 싣는 칸. 고른 부분은 본문보다 앞에 둔다(본문이 길어 잘려도 남게).
 * 본문에 없는 글(다른 편집기에서 고른 것)은 싣지 않는다.
 */
export const documentFields = (
  content: string,
  selected: string
): Record<string, string> => {
  if (!content) return {};
  const firstLine = selected.split("\n")[0];
  const fromThisDocument = !!firstLine && content.includes(firstLine);
  return {
    ...(fromThisDocument ? { [SELECTED_FIELD]: selected } : {}),
    본문: content,
  };
};

/**
 * 보드 문서 작성/수정 화면에서 Navbar Alter에 문서 초안 문맥을 등록한다.
 */
const useRegisterAlterDocument = (params: Params) => {
  const { registerPageContext } = useAlter();
  const getDocumentRef = useRef(params.getDocument);
  const setTitleRef = useRef(params.setTitle);
  const setContentRef = useRef(params.setContent);
  getDocumentRef.current = params.getDocument;
  setTitleRef.current = params.setTitle;
  setContentRef.current = params.setContent;

  useEffect(() => {
    if (params.enabled === false) return;

    return registerPageContext({
      pageType: "document",
      label: params.label || params.boardName || "문서 작성",
      boardId: params.boardId,
      boardName: params.boardName,
      getChatSnapshot: (opts) => {
        const doc = getDocumentRef.current() || { title: "", content: "" };
        const content = clipText(
          doc.content,
          ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS
        );
        return finalizeChatSnapshot(
          {
            summary: params.place || `보드 문서 — ${
              params.boardName || params.label || "문서"
            }`,
            items: [
              {
                title: String(doc.title || "(제목 없음)"),
                fields: documentFields(content, getSharedSelectionText()),
              },
            ],
            totalCount: 1,
            isPartial:
              String(doc.content || "").length >
              ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS,
          },
          { dataExpand: opts?.dataExpand }
        );
      },
      getDocument: () => {
        const doc = getDocumentRef.current() || { title: "", content: "" };
        return {
          title: String(doc.title || ""),
          content: String(doc.content || ""),
          boardName: params.boardName,
        };
      },
      getReviewDocument: () => {
        const doc = getDocumentRef.current() || { title: "", content: "" };
        return {
          title: String(doc.title || ""),
          content: String(doc.content || ""),
          fieldNames: [],
        };
      },
      applyDocumentDraft: (draft) => {
        const nextContent = normalizeDocumentDraftContent(
          String(draft?.content ?? "")
        );
        if (!nextContent.trim()) {
          return { applied: false };
        }
        const nextTitle = String(draft?.title ?? "").trim();
        const titleNow = () => String(getDocumentRef.current()?.title || "");
        const titleBefore = titleNow();
        // 편집기가 바뀐 곳을 표시하고 되돌릴 수 있게, 바꾸기 직전에 알린다.
        // 되돌리면 함께 바꾼 제목도 돌려놓되, 그사이 사용자가 고친 제목은 두고 간다.
        announceExternalEdit("Alter", () => {
          if (nextTitle && titleNow() === nextTitle) {
            setTitleRef.current(titleBefore);
          }
        });
        setContentRef.current(nextContent);
        if (nextTitle) {
          setTitleRef.current(nextTitle);
        }
        return { applied: true };
      },
      suggestedSkills: ["document-draft", "document-review", "chat"],
    });
  }, [
    params.enabled,
    params.label,
    params.place,
    params.boardId,
    params.boardName,
    registerPageContext,
  ]);
};

export default useRegisterAlterDocument;

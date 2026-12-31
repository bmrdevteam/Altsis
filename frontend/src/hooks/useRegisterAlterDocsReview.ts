import { useEffect, useRef } from "react";
import { useAlter } from "contexts/alterContext";
import {
  serializeDocsForReview,
  TDocsReviewSnapshot,
} from "pages/docs/serializeDocsForReview";
import {
  ALTER_CHAT_SNAPSHOT_LIMITS,
  clipText,
  finalizeChatSnapshot,
  TAlterChatSnapshot,
} from "utils/alterChatSnapshot";

/** 값을 실은 기록 항목의 이름을 함께 보낸다. 서버(utils/archiveKeptFromAi.js)가 막은 항목인지 다시 본다. */
const withArchiveLabels = (
  snapshot: TAlterChatSnapshot,
  archiveLabels: string[]
): TAlterChatSnapshot & { archiveLabels: string[] } => ({ ...snapshot, archiveLabels });

type Params = {
  enabled?: boolean;
  label?: string;
  formTitle?: string;
  studentLabel?: string;
  /** 현재 선택된 인쇄 양식 템플릿 (화면 표시 필드 기준 직렬화에 필요) */
  getFormData?: () => any;
  getDbData: () => any;
  /** 학교가 「AI에 보내기」를 끈 기록 항목 */
  keptLabels?: string[];
  /** 학생을 고르기 전 화면에서 고를 수 있는 학생 수 */
  studentCount?: number;
};

/**
 * 문서함(인쇄 양식) 화면에서 Navbar Alter에 문서 점검 문맥을 등록한다.
 * 점검 대상은 선택 양식에 바인딩되어 화면에 표시되는 필드만 포함한다.
 */
const useRegisterAlterDocsReview = (params: Params) => {
  const { registerPageContext } = useAlter();
  const getFormDataRef = useRef(params.getFormData ?? (() => undefined));
  const getDbDataRef = useRef(params.getDbData);
  getFormDataRef.current = params.getFormData ?? (() => undefined);
  getDbDataRef.current = params.getDbData;
  const keptLabelsRef = useRef(params.keptLabels);
  keptLabelsRef.current = params.keptLabels;

  useEffect(() => {
    if (params.enabled === false) return;

    return registerPageContext({
      pageType: "docs",
      label: params.label || params.formTitle || "문서 점검",
      getChatSnapshot: (opts) => {
        // 학생을 고르기 전에도 문서 화면임을 알린다. 없으면 Alter가 '일반' 화면으로 본다(이슈 #708).
        if (!getDbDataRef.current()) {
          const count = params.studentCount || 0;
          const waiting = finalizeChatSnapshot(
            {
              summary: `문서함 — ${params.formTitle || "문서"}. 학생을 아직 고르지 않아 이 화면에 문서 내용이 없습니다${
                count ? `(고를 수 있는 학생 ${count}명)` : ""
              }. 학생을 고르면 그 학생의 이 양식 문서가 보입니다. 이 화면은 미리보기·인쇄용이며, 세특 같은 내용은 수업 평가나 학생 기록에서 씁니다.`,
              items: [],
              totalCount: 0,
            },
            { dataExpand: opts?.dataExpand }
          );
          return withArchiveLabels(waiting, []);
        }
        const doc = serializeDocsForReview({
          formTitle: params.formTitle,
          studentLabel: params.studentLabel,
          formData: getFormDataRef.current(),
          dbData: getDbDataRef.current(),
          keptLabels: keptLabelsRef.current,
        });
        const content = clipText(
          doc.content,
          ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS
        );
        const snapshot = finalizeChatSnapshot(
          {
            summary: `문서함 — ${doc.title || params.formTitle || "문서"}${
              params.studentLabel ? ` · ${params.studentLabel}` : ""
            }`,
            items: [
              {
                title: String(doc.title || "(제목 없음)"),
                fields: content ? { 내용: content } : {},
              },
            ],
            totalCount: 1,
            isPartial:
              String(doc.content || "").length >
              ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS,
          },
          { dataExpand: opts?.dataExpand }
        );
        return withArchiveLabels(snapshot, doc.archiveLabels);
      },
      getReviewDocument: (): TDocsReviewSnapshot =>
        serializeDocsForReview({
          formTitle: params.formTitle,
          studentLabel: params.studentLabel,
          formData: getFormDataRef.current(),
          dbData: getDbDataRef.current(),
          keptLabels: keptLabelsRef.current,
        }),
      suggestedSkills: ["document-review", "chat"],
    });
  }, [
    params.enabled,
    params.label,
    params.formTitle,
    params.studentLabel,
    params.studentCount,
    registerPageContext,
  ]);
};

export default useRegisterAlterDocsReview;

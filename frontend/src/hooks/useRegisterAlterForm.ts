import { useEffect, useRef } from "react";
import { useAlter, TAlterFormDraft } from "contexts/alterContext";
import { finalizeChatSnapshot } from "utils/alterChatSnapshot";
import { FORM_BLOCKS_LEGEND, formAnswerFields, formBlocksReadText } from "utils/alterFormBlocks";
import { applyFormDraftToBlocks } from "utils/formDraftApply";
import { EditorBlock } from "editor/types";
import { buildFormListSnapshot } from "utils/alterFormList";

type Params = {
  enabled?: boolean;
  label?: string;
  formId?: string;
  formType?: string;
  getForm: () => {
    formId: string;
    title: string;
    formType: string;
    blocks: EditorBlock[];
    /** 양식 목록 화면: 저장된 양식들(종류별 개수, #1025) */
    list?: Array<{ title?: string; type?: string; archived?: boolean; userName?: string }>;
    /** 지금 탭(전체·보관됨 포함)과 검색으로 걸러 표에 보이는 양식 */
    tab?: string;
    shown?: Array<{ title?: string; type?: string; archived?: boolean; userName?: string }>;
    /** 편집 화면: 저장 안 한 고침이 있는가(#846 「이 양식 저장됐어?」). 서버 저장 시각은 서버가 붙인다. */
    dirty?: boolean;
  };
  applyFormDraft?: (next: {
    title: string;
    blocks: EditorBlock[];
  }) => { applied: boolean };
};

const formTypeLabel = (formType?: string) =>
  formType === "timetable"
    ? "시간표"
    : formType === "syllabus"
      ? "강의계획서"
      : formType === "print"
        ? "출력"
        : "양식";

/**
 * 관리자 양식 목록/에디터에서 Navbar Alter에 양식 초안 문맥을 등록한다.
 */
const useRegisterAlterForm = (params: Params) => {
  const { registerPageContext } = useAlter();
  const getFormRef = useRef(params.getForm);
  const applyRef = useRef(params.applyFormDraft);
  getFormRef.current = params.getForm;
  applyRef.current = params.applyFormDraft;

  useEffect(() => {
    if (params.enabled === false) return;

    return registerPageContext({
      pageType: "form-editor",
      label:
        params.label ||
        `${formTypeLabel(params.formType)} 양식`,
      getChatSnapshot: (opts) => {
        const cur = getFormRef.current();
        const blocks = cur.blocks || [];
        // 양식 목록 화면은 빈 양식 하나를 보내 "1개·제목 없음"으로 답했다(#1025). 열린 양식이 없으면 저장된 목록(종류 포함)을 보내고, 목록도 없으면 보이는 표를 읽게 비운다.
        if (!cur.formId && !cur.title && !blocks.length) {
          if (!cur.list) return null;
          const snap = buildFormListSnapshot(cur.list, cur.tab || formTypeLabel(cur.formType), cur.shown);
          return finalizeChatSnapshot(snap, { dataExpand: opts?.dataExpand });
        }
        // 표를 크기로만, 글을 80자로만 보내 칸 이름·입력칸·안내 문구를 "정보 없음"이라 답했다(#1230). 보이는 대로 싣고, 넘치면 자른 곳을 알린다.
        const read = formBlocksReadText(blocks, opts?.dataExpand ? 30000 : 9000);
        const questions = formAnswerFields(blocks);
        return finalizeChatSnapshot(
          {
            summary: `관리자 양식 — ${cur.title || params.label || "양식"}. ${FORM_BLOCKS_LEGEND}`,
            items: [
              {
                title: String(cur.title || "(제목 없음)"),
                fields: {
                  유형: formTypeLabel(cur.formType),
                  // 관리자 양식은 틀이라 응답을 받지 않는다(#1184 #1195). 응답 제출·현황은 보드 활동에서 한다.
                  응답: "받지 않음(관리자 양식은 시간표·강의계획서·출력 틀, 답을 받는 신청서·설문은 보드 활동)",
                  질문: questions.length
                    ? `${questions.length}개 — ${questions.map((q, i) => `${i + 1}. ${q}`).join(" / ")}`
                    : "답하는 칸 없음",
                  블록: read.text || "(없음)",
                  블록수: String(blocks.length),
                  ...(cur.formId ? { 양식ID: String(cur.formId) } : {}),
                  ...(typeof cur.dirty === "boolean"
                    ? cur.dirty ? { 저장전고침: "화면에 저장 안 한 고침이 있음(화면 「저장」을 눌러야 서버에 저장됨)" } : { 저장상태: "화면 고침이 모두 저장됨" }
                    : {}),
                  ...(read.cut ? { 잘림: read.cut } : {}),
                },
              },
            ],
            totalCount: 1,
            isPartial: read.shown < blocks.length,
          },
          { dataExpand: opts?.dataExpand }
        );
      },
      getForm: () => {
        const cur = getFormRef.current();
        return {
          formId: String(cur.formId || ""),
          title: String(cur.title || ""),
          formType: cur.formType || "other",
          blocks: cur.blocks || [],
        };
      },
      applyFormDraft: applyRef.current
        ? (draft: TAlterFormDraft) => {
            const cur = getFormRef.current();
            const result = applyFormDraftToBlocks(
              { title: cur.title, blocks: cur.blocks || [] },
              draft
            );
            if (!result.applied) return { applied: false };
            return (
              applyRef.current?.({
                title: result.title,
                blocks: result.blocks,
              }) || { applied: false }
            );
          }
        : undefined,
      suggestedSkills: ["form-draft", "chat"],
    });
  }, [
    params.enabled,
    params.label,
    params.formId,
    params.formType,
    registerPageContext,
  ]);
};

export default useRegisterAlterForm;

import { useEffect, useRef } from "react";
import { useAlter, TAlterFormDraft } from "contexts/alterContext";
import {
  clipText,
  finalizeChatSnapshot,
} from "utils/alterChatSnapshot";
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
        const cap = opts?.dataExpand ? 20 : 8;
        const lines = blocks.slice(0, cap).map((b, i) => {
          if (b.type === "table") {
            const table = (b.data as { table?: unknown[][] })?.table || [];
            return `${i + 1}. 표 ${table.length}행 × ${table[0]?.length || 0}열`;
          }
          if (b.type === "paragraph") {
            return `${i + 1}. 텍스트 ${clipText(
              String((b.data as { text?: string })?.text || ""),
              80
            )}`;
          }
          if (b.type === "chart") {
            const c = b.data as {
              title?: string;
              chartType?: string;
              categoryField?: string;
              series?: { field?: string }[];
            };
            const values = (c.series || []).map((v) => v.field).join(", ");
            return `${i + 1}. 그래프 ${c.chartType || ""} ${clipText(
              c.title || "",
              40
            )} (항목 ${c.categoryField || "-"} / 값 ${values || "-"})`;
          }
          return `${i + 1}. ${b.type}`;
        });
        return finalizeChatSnapshot(
          {
            summary: `관리자 양식 — ${cur.title || params.label || "양식"}`,
            items: [
              {
                title: String(cur.title || "(제목 없음)"),
                fields: {
                  유형: formTypeLabel(cur.formType),
                  // 관리자 양식은 틀이라 응답을 받지 않는다(#1184 #1195). 응답 제출·현황은 보드 활동에서 한다.
                  응답: "받지 않음(관리자 양식은 시간표·강의계획서·출력 틀, 답을 받는 신청서·설문은 보드 활동)",
                  블록: lines.join("\n") || "(없음)",
                  블록수: String(blocks.length),
                },
              },
            ],
            totalCount: 1,
            isPartial: blocks.length > cap,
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

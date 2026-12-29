import { useEffect, useRef } from "react";
import {
  TAlterFormResponseDraft,
  useAlter,
} from "contexts/alterContext";
import { TAltFormField } from "types/altForm";
import {
  applyFormResponseByField,
  isFormResponseWritableType,
  TFormResponseFieldMeta,
  TFormResponseUserCandidate,
} from "utils/formResponseDraft";
import {
  applyPeopleDraft,
  describeFormResponsePeople,
  isPeopleDraft,
  TPeopleContext,
} from "utils/formResponsePeople";
import {
  clipText,
  finalizeChatSnapshot,
} from "utils/alterChatSnapshot";

type Params = {
  enabled?: boolean;
  label?: string;
  boardId?: string;
  boardName?: string;
  formId?: string;
  formTitle?: string;
  fields: TAltFormField[];
  data: Record<string, unknown>;
  setValue: (fieldId: string, value: unknown) => void;
  userCandidates?: TFormResponseUserCandidate[];
  /** 결재·회람 후보와 회람 위치(결재 칸 안인지) */
  getPeopleContext?: () => TPeopleContext;
};

/**
 * 양식 응답(compose) 화면에서 Navbar Alter에 응답 초안 문맥을 등록한다.
 */
const useRegisterAlterFormResponse = (params: Params) => {
  const { registerPageContext } = useAlter();
  const fieldsRef = useRef(params.fields);
  const dataRef = useRef(params.data);
  const setValueRef = useRef(params.setValue);
  const candidatesRef = useRef(params.userCandidates || []);
  const peopleRef = useRef(params.getPeopleContext);
  peopleRef.current = params.getPeopleContext;
  fieldsRef.current = params.fields;
  dataRef.current = params.data;
  setValueRef.current = params.setValue;
  candidatesRef.current = params.userCandidates || [];

  useEffect(() => {
    if (params.enabled === false || !params.formId) return;

    return registerPageContext({
      pageType: "form-response",
      label:
        params.label ||
        (params.formTitle
          ? `${params.boardName || ""} · ${params.formTitle}`.trim()
          : "양식 응답"),
      boardId: params.boardId,
      boardName: params.boardName,
      formId: params.formId,
      getChatSnapshot: (opts) => {
        const fields = fieldsRef.current || [];
        const data = dataRef.current || {};
        const itemFields: Record<string, string> = {};
        const cellCap = opts?.dataExpand ? 800 : 300;
        for (const f of fields) {
          if (f.type === "content" || f.type === "approval") continue;
          const clipped = clipText(data[f._id], cellCap);
          if (clipped) itemFields[f.label || f._id] = clipped;
          else itemFields[f.label || f._id] = "(비어 있음)";
        }
        return finalizeChatSnapshot(
          {
            summary: `양식 응답 — ${params.formTitle || params.label || "양식"}`,
            items: [
              {
                title: params.formTitle || "응답",
                fields: itemFields,
              },
            ],
            // 응답 문서 1건 — totalCount는 필드 수가 아님
            totalCount: 1,
          },
          { dataExpand: opts?.dataExpand }
        );
      },
      getFormResponse: () => {
        const fields = fieldsRef.current || [];
        const data = dataRef.current || {};
        return {
          formId: params.formId || "",
          formTitle: params.formTitle || "",
          boardName: params.boardName,
          fields: fields.map((f) => ({
            fieldId: f._id,
            label: f.label,
            type: f.type,
            permission: f.permission,
            options: f.options,
            template: f.content,
            validation: f.validation as
              | { min?: number; max?: number }
              | undefined,
            currentValue: data[f._id],
            people: describeFormResponsePeople(f, data[f._id], peopleRef.current?.()),
          })),
          responses: { ...data },
          userCandidates: candidatesRef.current,
        };
      },
      applyFormResponseDraft: (draft: TAlterFormResponseDraft) => {
        const fields = (fieldsRef.current || [])
          .filter((f) => isFormResponseWritableType(f.type))
          .map(
            (f): TFormResponseFieldMeta => ({
              fieldId: f._id,
              label: f.label,
              type: f.type,
              options: f.options,
              template: f.content,
              validation: f.validation as
                | { min?: number; max?: number }
                | undefined,
            })
          );
        // 「되돌리기」용: 넣기 전 값. 저장 전 화면 값만 되돌린다(저장은 양식에서 한다).
        const before: Record<string, unknown> = { ...(dataRef.current || {}) };
        const touched = [...Object.keys(draft?.byField || {}), ...Object.keys(draft?.files || {})];
        const undo = () => touched.forEach((fieldId) => setValueRef.current(fieldId, before[fieldId]));
        // 결재·회람은 결재선에 맞춰 화면 함수로 값을 짓는다(#868 #829).
        const byField = { ...((draft?.byField || {}) as Record<string, unknown>) };
        const people = peopleRef.current?.();
        let peopleApplied = 0;
        for (const [fieldId, raw] of Object.entries(byField)) {
          if (!isPeopleDraft(raw)) continue;
          delete byField[fieldId];
          const field = (fieldsRef.current || []).find((f) => f._id === fieldId);
          if (!field || !people) continue;
          const next = applyPeopleDraft(field, dataRef.current?.[fieldId], raw, people, !!draft?.fillEmptyOnly);
          if (next == null) continue;
          setValueRef.current(fieldId, next);
          peopleApplied += 1;
        }
        const result = applyFormResponseByField({
          byField,
          fields,
          current: dataRef.current || {},
          userCandidates: candidatesRef.current,
          fillEmptyOnly: !!draft?.fillEmptyOnly,
          setValue: setValueRef.current,
        });
        // 파일 칸은 덮어쓰지 않고 덧붙인다(이미 올린 파일을 지우지 않게).
        const fileFieldIds = new Set(
          (fieldsRef.current || [])
            .filter((f) => f.type === "file")
            .map((f) => f._id)
        );
        let filesApplied = 0;
        for (const [fieldId, items] of Object.entries(draft?.files || {})) {
          if (!fileFieldIds.has(fieldId) || !items?.length) continue;
          const before = Array.isArray(dataRef.current?.[fieldId])
            ? (dataRef.current[fieldId] as Array<{ key?: string }>)
            : [];
          const keys = new Set(before.map((item) => item?.key));
          const added = items.filter((item) => !keys.has(item.key));
          if (!added.length) continue;
          setValueRef.current(fieldId, [...before, ...added]);
          filesApplied += 1;
        }
        return { ...result, applied: result.applied + filesApplied + peopleApplied, undo };
      },
      suggestedSkills: ["form-response-draft", "chat"],
    });
  }, [
    params.enabled,
    params.label,
    params.boardId,
    params.boardName,
    params.formId,
    params.formTitle,
    registerPageContext,
  ]);
};

export default useRegisterAlterFormResponse;

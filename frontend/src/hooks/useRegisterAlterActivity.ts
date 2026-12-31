import { useEffect, useRef } from "react";
import { useAlter, TAlterActivityDraft } from "contexts/alterContext";
import { TAltFormField, TFormRubric } from "types/altForm";
import {
  normalizeActivityDraftBundle,
  keepActivityFieldIds,
  toActivityAccessSnapshot,
  toActivitySettingsSnapshot,
  TActivityAccessGroups,
  TActivityBuilderSettings,
  TActivityDraftAccess,
} from "utils/activityDraft";
import { finalizeChatSnapshot } from "utils/alterChatSnapshot";
import { activitySnapshotFields } from "utils/alterActivitySnapshot";

type Params = {
  enabled?: boolean;
  label?: string;
  boardId?: string;
  boardName?: string;
  formId?: string;
  getActivity: () => {
    title: string;
    description: string;
    fields: TAltFormField[];
    settings: TActivityBuilderSettings;
    rubrics: TFormRubric[];
    restrictMembers: boolean;
    restrictWriters: boolean;
    memberGroups: TActivityAccessGroups;
    writerGroups: TActivityAccessGroups;
  };
  setTitle: (title: string) => void;
  setDescription: (description: string) => void;
  setFields: (fields: TAltFormField[]) => void;
  setSettings: (
    settings:
      | TActivityBuilderSettings
      | ((prev: TActivityBuilderSettings) => TActivityBuilderSettings)
  ) => void;
  setRubrics: (rubrics: TFormRubric[]) => void;
  applyAccess?: (access: TActivityDraftAccess) => void;
};

/**
 * 활동(양식) 작성/수정 화면에서 Navbar Alter에 활동 초안 문맥을 등록한다.
 */
const useRegisterAlterActivity = (params: Params) => {
  const { registerPageContext } = useAlter();
  const getActivityRef = useRef(params.getActivity);
  const setTitleRef = useRef(params.setTitle);
  const setDescriptionRef = useRef(params.setDescription);
  const setFieldsRef = useRef(params.setFields);
  const setSettingsRef = useRef(params.setSettings);
  const setRubricsRef = useRef(params.setRubrics);
  const applyAccessRef = useRef(params.applyAccess);
  getActivityRef.current = params.getActivity;
  setTitleRef.current = params.setTitle;
  setDescriptionRef.current = params.setDescription;
  setFieldsRef.current = params.setFields;
  setSettingsRef.current = params.setSettings;
  setRubricsRef.current = params.setRubrics;
  applyAccessRef.current = params.applyAccess;

  useEffect(() => {
    if (params.enabled === false) return;

    return registerPageContext({
      pageType: "activity",
      label: params.label || params.boardName || "활동 작성",
      boardId: params.boardId,
      boardName: params.boardName,
      formId: params.formId,
      getChatSnapshot: (opts) => {
        const cur = getActivityRef.current();
        const fields = cur.fields || [];
        const fieldCap = opts?.dataExpand ? 80 : 30;
        return finalizeChatSnapshot(
          {
            summary: `활동/양식 작성 — ${cur.title || params.label || "활동"}`,
            items: [
              {
                title: String(cur.title || "(제목 없음)"),
                // 시작일·마감일·필수 표시까지 화면에 보이는 값을 싣는다(#1442).
                fields: activitySnapshotFields(cur, fieldCap),
              },
            ],
            totalCount: 1,
            isPartial: fields.length > fieldCap,
          },
          { dataExpand: opts?.dataExpand }
        );
      },
      getActivity: () => {
        const cur = getActivityRef.current();
        return {
          title: String(cur.title || ""),
          description: String(cur.description || ""),
          fields: cur.fields || [],
          settings: toActivitySettingsSnapshot(cur.settings),
          rubrics: cur.rubrics || [],
          boardName: params.boardName,
          access: toActivityAccessSnapshot(
            cur.restrictMembers,
            cur.memberGroups,
            cur.restrictWriters,
            cur.writerGroups
          ),
        };
      },
      applyActivityDraft: (draft: TAlterActivityDraft) => {
        const { fields, settings, rubrics, access } =
          normalizeActivityDraftBundle({
            fields: draft?.fields,
            settings: draft?.settings,
            rubrics: draft?.rubrics,
            access: draft?.access,
          });
        if (fields.length === 0) {
          return { applied: false };
        }
        // 이름·형식이 같은 문항은 지금 id를 이어 써 이미 받은 응답이 끊기지 않게 한다(#765).
        const keptFields = keepActivityFieldIds(
          (getActivityRef.current().fields || []) as any[],
          fields
        );
        const title = String(draft?.title ?? "").trim();
        if (title) setTitleRef.current(title);
        setDescriptionRef.current(String(draft?.description ?? ""));
        setFieldsRef.current(keptFields);
        setSettingsRef.current({ ...settings, aiUse: getActivityRef.current().settings.aiUse }); // AI 사용 범위는 교사가 정한다
        setRubricsRef.current(rubrics);
        if (access) applyAccessRef.current?.(access);
        return { applied: true };
      },
      suggestedSkills: ["activity-draft", "chat"],
    });
  }, [
    params.enabled,
    params.label,
    params.boardId,
    params.boardName,
    params.formId,
    registerPageContext,
  ]);
};

export default useRegisterAlterActivity;

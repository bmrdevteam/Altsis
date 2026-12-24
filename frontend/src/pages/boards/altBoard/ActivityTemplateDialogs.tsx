/**
 * @file 보드 활동의 템플릿 창 둘(#2786): 템플릿을 골라 이 보드에 적용하기, 활동을 템플릿으로 저장하기.
 * 목록·미리 보기·저장 창은 공용 컴포넌트(components/template)이고, 여기서는 보드 활동에 맞는 것만 정한다:
 * 미리 보기 줄(칸 이름과 칸 종류)과 적용할 곳(이 보드, 지금 학기).
 */
import TemplatePicker from "components/template/TemplatePicker";
import TemplateSaveDialog from "components/template/TemplateSaveDialog";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TAltForm } from "types/altForm";
import {
  TTemplate,
  TTemplatePeople,
  TTemplatePreviewRow,
} from "types/template";
import { fieldTypeLabel } from "./formFieldLabel";

/** 템플릿 본문(보드 활동)의 칸을 순서대로, 이름과 종류로 */
export const boardActivityPreviewRows = (
  payload: any,
): TTemplatePreviewRow[] => {
  const fields: any[] = Array.isArray(payload?.fields) ? payload.fields : [];
  return fields
    .map((field, index) => ({ field, index }))
    .sort(
      (a, b) =>
        (Number(a.field?.order) || 0) - (Number(b.field?.order) || 0) ||
        a.index - b.index,
    )
    .map(({ field, index }) => {
      const type = fieldTypeLabel(field?.type);
      const label = String(field?.label || "").trim();
      return {
        key: String(field?._id ?? index),
        label: label || type,
        meta: label ? type : undefined,
      };
    });
};

type Props = {
  boardId: string;
  /** AI 대화 칸을 쓸 수 있는지 볼 학기 */
  seasonId?: string;
  pickerOpen: boolean;
  onClosePicker: () => void;
  /** 템플릿으로 저장할 활동. 없으면 저장 창을 닫아 둔다 */
  saveSource: TAltForm | null;
  onCloseSave: () => void;
  /** 적용해 비공개 활동이 생겼다. people.missing은 결재자·회람 대상을 되살리지 못한 자리 수 */
  onApplied: (form: TAltForm, people?: TTemplatePeople) => void;
  onSaved: (template: TTemplate) => void;
};

const ActivityTemplateDialogs = ({
  boardId,
  seasonId,
  pickerOpen,
  onClosePicker,
  saveSource,
  onCloseSave,
  onApplied,
  onSaved,
}: Props) => {
  const TemplateAPI = useTemplateAPI();

  const apply = async (template: TTemplate) => {
    const { form, people } = await TemplateAPI.CApplyTemplate<TAltForm>({
      params: { _id: template._id },
      data: { board: boardId, ...(seasonId ? { season: seasonId } : {}) },
    });
    onClosePicker();
    onApplied(form, people);
  };

  return (
    <>
      {pickerOpen && (
        <TemplatePicker
          kind="boardActivity"
          previewRows={boardActivityPreviewRows}
          onApply={apply}
          onClose={onClosePicker}
        />
      )}
      {saveSource && (
        <TemplateSaveDialog
          kind="boardActivity"
          sourceId={saveSource._id}
          defaultTitle={saveSource.title || ""}
          onClose={onCloseSave}
          onSaved={(template) => {
            onCloseSave();
            onSaved(template);
          }}
        />
      )}
    </>
  );
};

export default ActivityTemplateDialogs;

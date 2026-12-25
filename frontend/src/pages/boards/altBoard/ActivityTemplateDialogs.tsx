/**
 * @file 보드 활동의 템플릿 창 둘(#2786): 템플릿을 골라 이 보드에 적용하기, 활동을 템플릿으로 저장하기.
 * 목록·미리 보기·저장 창은 공용 컴포넌트(components/template)이고, 여기서는 보드 활동에 맞는 것만 정한다:
 * 미리 보기 줄(칸 이름과 칸 종류), 「응답 화면」(ActivityTemplateLook), 적용할 곳(이 보드, 지금 학기).
 * 저장할 때는 분류(#2813)를 함께 고른다. 작성자가 「수정」에서 내용을 바꿀 때는 이 보드의 활동 가운데 하나를 고른다(#2818).
 */
import SourceSelect from "components/template/SourceSelect";
import TemplatePicker from "components/template/TemplatePicker";
import TemplateSaveDialog from "components/template/TemplateSaveDialog";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TAltForm } from "types/altForm";
import {
  TTemplate,
  TTemplateDetail,
  TTemplateKind,
  TTemplatePeople,
  TTemplatePreviewRow,
} from "types/template";
import ActivityTemplateLook, {
  orderedTemplateFields,
} from "./ActivityTemplateLook";
import { fieldTypeLabel } from "./formFieldLabel";

/** 이 화면의 고르기 창이 보여 주는 종류. 묶음은 분류다(신청·결재, 수업 활동 …) */
const PICKER_KINDS: readonly TTemplateKind[] = ["boardActivity"];

const renderLook = (detail: TTemplateDetail) => (
  <ActivityTemplateLook payload={detail.payload} />
);

/** 템플릿 본문(보드 활동)의 칸을 순서대로, 이름과 종류로 */
export const boardActivityPreviewRows = (
  payload: any,
): TTemplatePreviewRow[] => {
  return orderedTemplateFields(payload).map((field, index) => {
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
  /** 이 보드의 활동들: 「내용 바꾸기」에서 다시 담을 것을 고른다(웹앱 활동은 템플릿에 담기지 않아 뺀다) */
  activities?: TAltForm[];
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
  activities = [],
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
          kinds={PICKER_KINDS}
          previewRows={boardActivityPreviewRows}
          renderLook={renderLook}
          editContent={(_template, onChange) => (
            <SourceSelect
              load={async () =>
                activities
                  .filter((form) => form.kind !== "app")
                  .map((form) => ({ _id: form._id, title: form.title || "" }))
              }
              onChange={onChange}
            />
          )}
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

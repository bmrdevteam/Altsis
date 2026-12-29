/**
 * @file 보드 활동의 템플릿 창 둘(#2786): 템플릿을 골라 이 보드에 적용하기, 활동을 템플릿으로 저장하기.
 * 템플릿 창과 저장 창은 공용 컴포넌트(components/template)이고, 여기서는 적용할 곳(이 보드, 지금 학기)만 정한다.
 * 저장할 때는 분류(#2813)를 함께 고른다. 작성자가 「수정」에서 내용을 바꿀 때는 이 보드의 활동 가운데 하나를 고른다(#2818).
 */
import { lazy, Suspense } from "react";
import SourceSelect from "components/template/SourceSelect";
import TemplateSaveDialog from "components/template/TemplateSaveDialog";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TAltForm } from "types/altForm";
import { TTemplate, TTemplateKind, TTemplatePeople } from "types/template";

const TemplatePage = lazy(() => import("components/template/page/TemplatePage"));

/** 이 보드에 바로 넣는 종류 */
const HERE_KINDS: readonly TTemplateKind[] = ["boardActivity"];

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
  /** 템플릿 창에서 여러 보드에 넣었다. 이 보드가 들었을 수 있어 목록을 다시 읽는다 */
  onRefresh?: () => void;
  onSaved: (template: TTemplate, left: number) => void;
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
  onRefresh,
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
        <Suspense fallback={null}>
          <TemplatePage
            tab="activity"
            here={{
              kinds: HERE_KINDS,
              apply,
              editContent: (_template, onChange) => (
                <SourceSelect
                  load={async () =>
                    activities
                      .filter((form) => form.kind !== "app")
                      .map((form) => ({
                        _id: form._id,
                        title: form.title || "",
                      }))
                  }
                  onChange={onChange}
                />
              ),
            }}
            onApplied={onRefresh}
            onClose={onClosePicker}
          />
        </Suspense>
      )}
      {saveSource && (
        <TemplateSaveDialog
          kind="boardActivity"
          sourceId={saveSource._id}
          defaultTitle={saveSource.title || ""}
          onClose={onCloseSave}
          onSaved={(template, left) => {
            onCloseSave();
            onSaved(template, left);
          }}
        />
      )}
    </>
  );
};

export default ActivityTemplateDialogs;

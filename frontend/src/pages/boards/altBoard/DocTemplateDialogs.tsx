/**
 * @file 보드 문서의 템플릿 창 둘(#2822): 템플릿을 골라 이 보드에 초안 문서 만들기, 문서를 템플릿으로 저장하기.
 * 목록·미리 보기·저장 창은 공용 컴포넌트(components/template)다. 묶음은 「문서」 하나이고 미리 보기는 본문이다.
 * 템플릿에는 제목·본문·분류만 담긴다(작성자·대상 사람·첨부는 서버가 뺀다).
 */
import TemplatePicker from "components/template/TemplatePicker";
import TemplateSaveDialog from "components/template/TemplateSaveDialog";
import {
  boardTemplateRows,
  renderBoardTemplate,
} from "components/template/boardTemplates";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TPost } from "types/post";
import { TTemplate, TTemplateKind } from "types/template";

const PICKER_KINDS: readonly TTemplateKind[] = ["boardPost"];

type Props = {
  boardId: string;
  pickerOpen: boolean;
  onClosePicker: () => void;
  /** 템플릿으로 저장할 문서. 없으면 저장 창을 닫아 둔다 */
  saveSource: Pick<TPost, "_id" | "title"> | null;
  onCloseSave: () => void;
  /** 적용해 초안 문서가 생겼다 */
  onApplied: (post: TPost) => void;
  onSaved: (template: TTemplate) => void;
};

const DocTemplateDialogs = ({
  boardId,
  pickerOpen,
  onClosePicker,
  saveSource,
  onCloseSave,
  onApplied,
  onSaved,
}: Props) => {
  const TemplateAPI = useTemplateAPI();

  const apply = async (template: TTemplate) => {
    const { post } = await TemplateAPI.CApplyTemplate({
      params: { _id: template._id },
      data: { board: boardId },
    });
    onClosePicker();
    if (post) onApplied(post);
  };

  return (
    <>
      {pickerOpen && (
        <TemplatePicker
          kinds={PICKER_KINDS}
          previewRows={boardTemplateRows}
          renderPreview={renderBoardTemplate}
          onApply={apply}
          onClose={onClosePicker}
        />
      )}
      {saveSource && (
        <TemplateSaveDialog
          kind="boardPost"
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

export default DocTemplateDialogs;

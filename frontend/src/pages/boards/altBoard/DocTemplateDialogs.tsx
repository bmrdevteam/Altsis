/**
 * @file 보드 문서의 템플릿 창 둘(#2822): 템플릿을 골라 이 보드에 초안 문서 만들기, 문서를 템플릿으로 저장하기.
 * 템플릿 창과 저장 창은 공용 컴포넌트(components/template)다. 스타일을 골라 적용하면 그 스타일을 입은 초안이 된다.
 * 템플릿에는 제목·본문·분류만 담긴다(작성자·대상 사람·첨부는 서버가 뺀다).
 */
import { lazy, Suspense } from "react";
import TemplateSaveDialog from "components/template/TemplateSaveDialog";
import useDocApply from "components/template/page/useDocApply";
import { TPost } from "types/post";
import { TTemplate, TTemplateKind } from "types/template";

const TemplatePage = lazy(() => import("components/template/page/TemplatePage"));

const HERE_KINDS: readonly TTemplateKind[] = ["boardPost"];

type Props = {
  boardId: string;
  pickerOpen: boolean;
  onClosePicker: () => void;
  /** 템플릿으로 저장할 문서. 없으면 저장 창을 닫아 둔다 */
  saveSource: Pick<TPost, "_id" | "title"> | null;
  onCloseSave: () => void;
  /** 적용해 초안 문서가 생겼다 */
  onApplied: (post: TPost) => void;
  /** 템플릿 창에서 여러 보드에 넣었다. 이 보드가 들었을 수 있어 목록을 다시 읽는다 */
  onRefresh?: () => void;
  onSaved: (template: TTemplate, left: number) => void;
};

const DocTemplateDialogs = ({
  boardId,
  pickerOpen,
  onClosePicker,
  saveSource,
  onCloseSave,
  onApplied,
  onRefresh,
  onSaved,
}: Props) => {
  const applyDoc = useDocApply();

  const apply = async (template: TTemplate, content?: string) => {
    const post = await applyDoc(template._id, boardId, content);
    onClosePicker();
    if (post) onApplied(post);
  };

  return (
    <>
      {pickerOpen && (
        <Suspense fallback={null}>
          <TemplatePage
            tab="doc"
            here={{ kinds: HERE_KINDS, apply }}
            onApplied={onRefresh}
            onClose={onClosePicker}
          />
        </Suspense>
      )}
      {saveSource && (
        <TemplateSaveDialog
          kind="boardPost"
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

export default DocTemplateDialogs;

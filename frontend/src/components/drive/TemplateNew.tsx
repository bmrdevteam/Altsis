/** 템플릿에서 만들기: 보드 문서 템플릿의 본문으로 새 문서(.md)를 만든다. 「새로 만들기」에서 고를 때 비로소 불러온다. */
import TemplatePicker from "components/template/TemplatePicker";
import { boardTemplateRows, renderBoardTemplate } from "components/template/boardTemplates";
import { DriveAPI } from "hooks/useDriveAPI";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TDriveItem, TDriveTarget } from "types/drive";
import { TBoardPostPayload, TTemplate } from "types/template";
import { fileOfContent } from "./file/fileContent";

const KINDS = ["boardPost"] as const;

type Props = { to: TDriveTarget; onMade: (item: TDriveItem) => void; onClose: () => void };

const TemplateNew = ({ to, onMade, onClose }: Props) => {
  const { RTemplate } = useTemplateAPI();
  const make = async ({ _id, title }: TTemplate) => {
    const { template } = await RTemplate<TBoardPostPayload>({ params: { _id } });
    // 이름에 쓸 수 없는 글자는 서버가 뺀다.
    const { item } = await DriveAPI.CFile(to, await fileOfContent("document", template.payload.content ?? "", `${title}.md`), { keepBoth: true });
    onMade(item);
  };
  return <TemplatePicker kinds={KINDS} previewRows={boardTemplateRows} renderPreview={renderBoardTemplate} onApply={make} onClose={onClose} />;
};

export default TemplateNew;

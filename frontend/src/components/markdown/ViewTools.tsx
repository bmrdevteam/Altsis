import i18n from "i18n";
import { ReactNode, useState } from "react";
import type { Editor } from "@tiptap/react";
import RibbonButton from "components/editorRibbon/RibbonButton";
import DocBarIcon from "./docBarIcons";
import type { OutlineItem } from "./documentOutline";
import MarkdownShortcutsHelp from "./MarkdownShortcutsHelp";
import OutlineButton from "./OutlineButton";
import style from "./markdown.module.scss";

type Props = {
  editor: Editor;
  headings: OutlineItem[];
  /** 마크다운 창으로 편집 중이면 문서를 읽는 도구(쪽·개요)는 숨긴다 */
  sourceMode: boolean;
  onSourceMode: () => void;
  pageView: boolean;
  onPageView: () => void;
  /** 전체 화면 단추. 도구 줄 오른쪽에 두는 편집기에는 없다 */
  fullscreen?: ReactNode;
};

/** 도구 줄의 「보기」 */
const ViewTools = ({ editor, headings, sourceMode, onSourceMode, pageView, onPageView, fullscreen }: Props) => {
  const [helpOpen, setHelpOpen] = useState(false);
  return (
    <>
      {!sourceMode && (
        <>
          <span className={style.wideOnly}>
            <RibbonButton icon={<DocBarIcon name="page" />} label={i18n.t("editor:doc.page")} title={i18n.t("editor:doc.pageViewTitle")} on={pageView} onClick={onPageView} />
          </span>
          <OutlineButton editor={editor} headings={headings} />
        </>
      )}
      <RibbonButton icon="markdown" label={i18n.t("editor:ribbon.markdown")} on={sourceMode} onClick={onSourceMode} />
      <span className={style.colorBtnWrapper}>
        <RibbonButton icon="keyboard" label={i18n.t("editor:ribbon.shortcuts")} title={i18n.t("editor:tb.shortcuts")} expanded={helpOpen} onClick={() => setHelpOpen(!helpOpen)} />
        {helpOpen && <MarkdownShortcutsHelp onClose={() => setHelpOpen(false)} />}
      </span>
      {fullscreen}
    </>
  );
};

export default ViewTools;

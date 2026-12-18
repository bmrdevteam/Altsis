import { useRef } from "react";
import { MarkdownViewer } from "components/markdown";
import normalizeAlterMarkdown from "utils/normalizeAlterMarkdown";
import AnswerActions from "./AnswerActions";
import DraftPreviewShell from "./DraftPreviewShell";
import DraftRichBody from "./DraftRichBody";
import { hasInteractiveFence, looksLikeDocumentHtml } from "./draftPreview";
import style from "../Alter.module.scss";

type Props = {
  content: string;
  className?: string;
  /** 답 아래에 복사·내려받기 줄을 둔다(다 끝난 답에만). */
  actions?: boolean;
};

export const AlterAssistantBody = ({ content, className, actions }: Props) => {
  const bodyRef = useRef<HTMLDivElement>(null);
  const normalized = normalizeAlterMarkdown(content);
  const hasFence = hasInteractiveFence(normalized);
  const isDoc = looksLikeDocumentHtml(normalized);
  const viewer = (
    <MarkdownViewer
      content={normalized}
      className={className || style.mdContent}
      escapeRawHtml={!isDoc}
      allowHtmlApp={hasFence}
      singleTilde={false}
    />
  );
  const actionRow = actions ? <AnswerActions content={normalized} bodyRef={bodyRef} copyOnly={hasFence} /> : null;

  if (!isDoc && !hasFence) {
    return (
      <>
        <div ref={bodyRef}>{viewer}</div>
        {actionRow}
      </>
    );
  }

  return (
    <>
      <DraftPreviewShell
        title="응답 미리보기"
        meta={{
          label: hasFence ? "앱" : "문서",
          variant: "neutral",
        }}
        source={<pre>{normalized}</pre>}
      >
        <div ref={bodyRef}>{isDoc && !hasFence ? <DraftRichBody content={normalized} /> : viewer}</div>
      </DraftPreviewShell>
      {actionRow}
    </>
  );
};

export default AlterAssistantBody;

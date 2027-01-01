import i18n from "i18n";
import { MarkdownViewer } from "components/markdown";
import normalizeAlterMarkdown from "utils/normalizeAlterMarkdown";
import DraftPreviewShell from "./DraftPreviewShell";
import DraftRichBody from "./DraftRichBody";
import { hasInteractiveFence, looksLikeDocumentHtml } from "./draftPreview";
import WebDocCard from "./WebDocCard";
import { hasWebDoc, splitWebDocs } from "./webDoc";
import style from "../Alter.module.scss";

type MarkdownProps = { content: string; className?: string; /** 답이 HTML 문서면 태그를 글로 바꾸지 않는다 */ raw?: boolean; /** 쓰는 중인 답의 낱말 그림(liveInk.ts) */ rehypeExtra?: unknown[] };

/** Alter가 쓴 글을 그리는 한 가지 방법(대화·활동 속 대화·전체 보기가 함께 쓴다) */
export const AlterMarkdown = ({ content, className, raw = false, rehypeExtra }: MarkdownProps) => (
  <MarkdownViewer content={content} className={className || style.mdContent} escapeRawHtml={!raw} singleTilde={false} outsideMedia="link" rehypeExtra={rehypeExtra} />
);

/** 기능 단추 없이 글만 그린다(활동 속 AI 대화 칸). Alter 대화의 답은 AnswerMessage가 그린다. */
export const AlterAssistantBody = ({ content, className }: Pick<MarkdownProps, "content" | "className">) => {
  const normalized = normalizeAlterMarkdown(content);
  const segments = splitWebDocs(normalized);
  if (hasWebDoc(segments)) {
    return (
      <div>
        {segments.map((part, i) =>
          part.type === "doc" ? <WebDocCard key={`doc-${i}`} doc={part.doc} /> : <AlterMarkdown key={`text-${i}`} content={part.text} className={className} />
        )}
      </div>
    );
  }
  const isDoc = looksLikeDocumentHtml(normalized);
  if (!isDoc || hasInteractiveFence(normalized)) return <AlterMarkdown content={normalized} className={className} raw={isDoc} />;
  return (
    <DraftPreviewShell title={i18n.t("alter:answer.responsePreview")} source={<pre>{normalized}</pre>} preview>
      <DraftRichBody content={normalized} />
    </DraftPreviewShell>
  );
};

export default AlterAssistantBody;

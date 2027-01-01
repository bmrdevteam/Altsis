/** 결재할 때 보는 답 하나. 할 일의 결재 창과 기록의 결재 보기가 함께 쓴다. */
import { DocumentView, MarkdownWysiwygView } from "components/markdown";
import { formatAiChatCell } from "./formAiChat";
import { formAnswerText } from "./formAnswerText";
import { formatReadableValue } from "./formFieldDisplay";
import FormFileAnswerList from "./FormFileAnswerList";
import type { TFormFileRef } from "./formFilePreview";
import { FormImageAnswerView } from "./FormImageAnswer";
import { FormLocationAnswerView } from "./FormLocationAnswer";
import style from "./altBoard.module.scss";

type Props = { field: { type: string; content?: string }; value: any; onPreview: (file: TFormFileRef) => void };

const Empty = () => <span style={{ color: "var(--text-color-2)", fontStyle: "italic" }}>—</span>;

const ApprovalAnswerView = ({ field, value, onPreview }: Props) => {
  if (field.type === "file") return <FormFileAnswerList items={Array.isArray(value) ? value : []} onPreview={onPreview} />;
  if (field.type === "link" && value && typeof value === "object" && value.url) {
    return (
      <a href={String(value.url).startsWith("http") ? value.url : `https://${value.url}`} target="_blank" rel="noopener noreferrer" className={style.uploadedFileLink}>
        {value.title || value.ogTitle || value.url}
      </a>
    );
  }
  if (field.type === "docResponse" && value) {
    return (
      <div className={style.contentFieldBody}>
        <MarkdownWysiwygView content={formatReadableValue(value)} />
      </div>
    );
  }
  if (field.type === "signature" || field.type === "drawing") return <FormImageAnswerView mode={field.type} value={value} />;
  if (field.type === "location") return <FormLocationAnswerView value={value} />;
  if (field.type === "content") {
    const text = field.content || value;
    if (!text) return <Empty />;
    return (
      <div className={style.contentFieldBody}>
        <DocumentView content={String(text)} />
      </div>
    );
  }
  const text = field.type === "aiChat" ? formatAiChatCell(value) : field.type === "userSelect" ? formatReadableValue(value) : formAnswerText(value, field);
  if (!text) return <Empty />;
  return field.type === "textarea" ? <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{text}</div> : <>{text}</>;
};

export default ApprovalAnswerView;

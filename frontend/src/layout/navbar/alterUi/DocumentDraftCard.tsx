import ApplyDraftButton from "./ApplyDraftButton";
import DraftPreviewShell from "./DraftPreviewShell";
import DraftRichBody from "./DraftRichBody";
import { looksLikeRichDraftText } from "./draftPreview";
import { docTypeLabel } from "./draftUi";
import { TAlterDocumentDraftResult } from "./types";
import { webDocFromDraft } from "./webDoc";
import { WebDocCard } from "./WebDocCard";
import style from "../Alter.module.scss";

type Props = {
  draft: TAlterDocumentDraftResult;
  applied: boolean;
  /** 이 화면에 문서를 넣을 곳이 있는가(문서 편집 화면). */
  canApply: boolean;
  onApply: () => void;
};

/**
 * 문서 초안 카드. 문서 종류를 보고 두 카드 중 하나를 낸다.
 * - 웹 문서(게임·웹 페이지): 누를 때만 막힌 창에서 실행하는 웹 문서 카드(webDoc.ts, 서버 core/webPage.js).
 * - 그 밖의 문서: 미리보기·PDF·마크다운 받기 카드.
 * 2026-12-18 시험 서버에서 스네이크 게임이 일반 문서 카드로 HTML 글자만 보여, 종류를 고르는 일을 여기 한 곳에 모았다.
 */
const DocumentDraftCard = ({ draft, applied, canApply, onApply }: Props) => {
  const web = webDocFromDraft(draft);
  if (web) return <WebDocCard doc={web} shareable />;
  const typeLabel = docTypeLabel(draft.docType);
  const content = draft.content || "";
  const title = draft.title || "문서 초안";
  return (
    <DraftPreviewShell
      title={title}
      kindLabel="문서"
      meta={{
        label: draft.writeMode === "refine" ? "있는 내용 다듬기" : "새로 쓰기",
        variant: "neutral",
      }}
      summary={[
        typeLabel || "문서",
        `${content.length.toLocaleString("ko-KR")}자`,
        // 일반 문서는 Altsis 어디에도 저장되지 않는다. 받기로 보관한다는 것을 카드가 직접 보인다(#750).
        ...(canApply ? [] : ["저장 안 됨 · 받기로 보관"]),
      ].join(" · ")}
      download={{ filename: title, text: `# ${title}\n\n${content}\n` }}
      source={<pre>{content}</pre>}
      actions={<ApplyDraftButton draft={draft} applied={applied} visible={canApply} onClick={onApply} />}
    >
      <div className={style.draftPreviewList}>
        {looksLikeRichDraftText(content) ? (
          <DraftRichBody content={content} />
        ) : (
          <p className={style.draftFieldValue}>{content}</p>
        )}
      </div>
    </DraftPreviewShell>
  );
};

export default DocumentDraftCard;

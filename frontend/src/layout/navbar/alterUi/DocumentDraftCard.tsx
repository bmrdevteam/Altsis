import { intlLocale } from "i18n/format";
import i18n from "i18n";
import SaveToDrive from "components/drive/SaveToDrive";
import useDriveEnabled from "components/drive/useDriveEnabled";
import ApplyDraftButton from "./ApplyDraftButton";
import DraftPreviewShell from "./DraftPreviewShell";
import DraftRichBody from "./DraftRichBody";
import { looksLikeRichDraftText } from "./draftPreview";
import { docTypeName } from "./draftLabels";
import { TAlterDocumentDraftResult } from "./types";
import { documentMarkdown } from "./styledDocument";
import { draftChecks } from "./draftChecks";
import { webDocFromDraft } from "./webDoc";
import { WebDocCard } from "./WebDocCard";
import dc from "./DraftCard.module.scss";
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
const OneDocumentCard = ({ draft, applied, canApply, onApply }: Props) => {
  const drive = useDriveEnabled();
  const web = webDocFromDraft(draft);
  if (web) return <WebDocCard doc={web} shareable />;
  const typeLabel = docTypeName(draft.docType);
  const content = draft.content || "";
  const shown = documentMarkdown(draft);
  const title = draft.title || i18n.t("alter:draft.documentDraft");
  return (
    <DraftPreviewShell
      title={title}
      kindLabel={i18n.t("alter:ui.document")}
      meta={{
        label: draft.writeMode === "refine" ? i18n.t("alter:draft.refine") : i18n.t("alter:draft.writeNew"),
        variant: "neutral",
      }}
      summary={[
        typeLabel || i18n.t("alter:ui.document"),
        ...(draft.look ? [i18n.t(`boards:sample.look.${draft.look}`)] : []),
        i18n.t(content.length === 1 ? "alter:draft.charCountOne" : "alter:draft.charCountMany", { n: content.length.toLocaleString(intlLocale()) }),
        // 일반 문서는 Altsis 어디에도 저장되지 않는다. 받기로 보관한다는 것을 카드가 직접 보인다(#750).
        ...(canApply ? [] : [i18n.t(drive ? "alter:draft.notSavedDrive" : "alter:draft.notSaved")]),
      ].join(" · ")}
      checkNote={draftChecks(draft) || undefined}
      download={{ filename: title, text: `# ${title}\n\n${content}\n` }}
      source={<pre>{content}</pre>}
      actions={
        <>
          <ApplyDraftButton draft={draft} applied={applied} visible={canApply} onClick={onApply} />
          <SaveToDrive make={async () => new File([content], `${title}.md`, { type: "text/plain" })} className={canApply ? dc.secondary : dc.primary} />
        </>
      }
    >
      <div className={style.draftPreviewList}>
        {looksLikeRichDraftText(shown) ? (
          <DraftRichBody content={shown} />
        ) : (
          <p className={style.draftFieldValue}>{content}</p>
        )}
      </div>
    </DraftPreviewShell>
  );
};

/** 한 턴에 문서를 여럿 만들었으면 만든 차례대로 카드를 하나씩 낸다. 화면에 채우기는 마지막 문서만 된다. */
const DocumentDraftCard = (props: Props) => (
  <>
    {(props.draft.earlier || []).map((doc, i) => (
      <OneDocumentCard key={`${i}-${doc.title}`} draft={doc} applied={false} canApply={false} onApply={props.onApply} />
    ))}
    <OneDocumentCard {...props} />
  </>
);

export default DocumentDraftCard;

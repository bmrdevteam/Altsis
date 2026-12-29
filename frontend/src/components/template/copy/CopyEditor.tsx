/**
 * 템플릿의 사본을 고쳐 새 템플릿으로 올리는 화면. 원본은 바뀌지 않고, 올리기 전에는 아무것도 저장되지 않는다.
 *  - 활동 · 문서 · 양식: 그 편집기가 바로 열린다
 *  - 보드 · 양식 세트: 담긴 것의 목록이 열리고, 하나씩 열어 고치거나 뺀다
 */
import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import base from "components/template/template.module.scss";
import useLeaveGuard, { leaveMessage } from "hooks/useLeaveGuard";
import { TTemplate, TTemplateDetail } from "types/template";
import CopyBar from "./CopyBar";
import { draftOf, nameIn, partIn, TCopyDraft, TCopyPart, withPart } from "./copyDraft";
import CopyParts from "./CopyParts";
import CopyUploadDialog from "./CopyUploadDialog";
import PartEditor from "./PartEditor";
import style from "./copy.module.scss";

type Props = {
  source: TTemplateDetail;
  /** 사본의 이름 */
  title: string;
  isOwner: boolean;
  onSaved: (template: TTemplate) => void;
  onClose: () => void;
};

/** 이름과 설명은 본문에서 고칠 수 있다. 고친 것을 템플릿의 이름과 설명으로 삼는다 */
const withPayload = (draft: TCopyDraft, payload: any): TCopyDraft => ({
  ...draft,
  payload,
  title: nameIn(draft.kind, payload) || draft.title,
  description: String(payload?.description || draft.description),
});

const CopyEditor = ({ source, title, isOwner, onSaved, onClose }: Props) => {
  const { t } = useTranslation("common");
  const [draft, setDraft] = useState(() => draftOf(source, title));
  /** 담긴 것을 고치거나 뺐는지(보드, 양식 세트) */
  const [changed, setChanged] = useState(false);
  const [part, setPart] = useState<TCopyPart | null>(null);
  /** 올리는 창. 닫으면 올리지 않은 것으로 편집기에 알린다 */
  const [upload, setUpload] = useState<{ draft: TCopyDraft; answer: (saved: boolean) => void } | null>(null);
  const holdsParts = draft.kind === "board" || draft.kind === "pack";
  useLeaveGuard(() => changed);

  const saveLabel = t(isOwner ? "template.upload" : "template.save");
  const askUpload = useCallback((next: TCopyDraft) => new Promise<boolean>((answer) => setUpload({ draft: next, answer })), []);
  const saveWhole = useCallback(
    (payload: any) => {
      const next = withPayload(draft, payload);
      return askUpload(next);
    },
    [draft, askUpload],
  );
  const change = (next: TCopyDraft) => {
    setDraft(next);
    setChanged(true);
  };
  const savePart = useCallback(
    async (payload: any) => {
      if (!part) return false;
      setDraft((prev) => withPart(prev, part, payload));
      setChanged(true);
      setPart(null);
      return true;
    },
    [part],
  );

  return createPortal(
    <div className={style.screen} role="dialog" aria-modal="true" aria-label={t("template.copy.make")}>
      {holdsParts ? (
        <>
          <CopyBar title={draft.title} onBack={() => (!changed || window.confirm(leaveMessage())) && onClose()}>
            <button type="button" className={base.primaryBtn} onClick={() => askUpload(draft)}>
              {saveLabel}
            </button>
          </CopyBar>
          <CopyParts draft={draft} onChange={change} onOpen={setPart} />
          {part?.kind && (
            <div className={style.screen}>
              <PartEditor kind={part.kind} payload={partIn(draft, part)} saveLabel={t("template.copy.done")} onSave={savePart} onClose={() => setPart(null)} />
            </div>
          )}
        </>
      ) : (
        <PartEditor kind={draft.kind} payload={draft.payload} saveLabel={saveLabel} onSave={saveWhole} onClose={onClose} />
      )}
      {upload && (
        <CopyUploadDialog
          draft={upload.draft}
          isOwner={isOwner}
          onClose={() => {
            upload.answer(false);
            setUpload(null);
          }}
          onSaved={(template) => {
            upload.answer(true);
            onSaved(template);
          }}
        />
      )}
    </div>,
    document.body,
  );
};

export default CopyEditor;

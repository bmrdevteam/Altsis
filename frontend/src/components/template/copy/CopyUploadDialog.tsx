/** 고친 사본을 새 템플릿으로 올린다: 이름, 설명, 분류, 공유 범위. 소유자의 것은 늘 「전체」다. */
import { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import NameCheckList, { useNameCheck } from "components/template/NameCheck";
import ShareChoice from "components/template/ShareChoice";
import TemplateDialog from "components/template/page/TemplateDialog";
import base from "components/template/template.module.scss";
import { isTitleInUse } from "components/template/templateFiles";
import TemplateFields, { hasCategory, TTemplateFields } from "components/template/TemplateFields";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TTemplate, TTemplateScope } from "types/template";
import { fileOf, TCopyDraft } from "./copyDraft";

type Props = { draft: TCopyDraft; isOwner: boolean; onSaved: (template: TTemplate) => void; onClose: () => void };

const CopyUploadDialog = ({ draft, isOwner, onSaved, onClose }: Props) => {
  const { t } = useTranslation("common");
  const { CTemplateFile } = useTemplateAPI();
  const nameCheck = useNameCheck();
  const [fields, setFields] = useState<TTemplateFields>({ title: draft.title, description: draft.description, category: draft.category ?? "etc" });
  const [scope, setScope] = useState<TTemplateScope>(isOwner ? "global" : "private");
  const [inUse, setInUse] = useState(false);
  const [busy, setBusy] = useState(false);
  const changed = () => {
    nameCheck.reset();
    setInUse(false);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !fields.title.trim()) return;
    setBusy(true);
    try {
      const { title, description, category } = fields;
      const file = fileOf({ ...draft, title: title.trim(), description, category: hasCategory(draft.kind) ? category : undefined });
      const saved = await nameCheck.send((acceptNameCheck) => CTemplateFile({ data: { file, scope, acceptNameCheck } }));
      if (saved) return onSaved(saved.template);
    } catch (err) {
      if (isTitleInUse(err)) setInUse(true);
      else ALERT_ERROR(err);
    }
    setBusy(false);
    return undefined;
  };

  return (
    <TemplateDialog
      title={t(isOwner ? "template.upload" : "template.saveTitle")}
      busy={busy}
      onClose={onClose}
      onSubmit={save}
      actions={
        <button type="submit" className={base.primaryBtn} disabled={busy || !fields.title.trim()}>
          {t(busy ? "template.saving" : nameCheck.found ? "template.nameCheck.proceed" : isOwner ? "template.upload" : "template.save")}
        </button>
      }
    >
      <TemplateFields
        kind={draft.kind}
        value={fields}
        onChange={(next) => {
          setFields(next);
          changed();
        }}
      />
      {inUse && (
        <p className={base.dangerBtn} role="alert">
          {t("template.copy.sameName")}
        </p>
      )}
      {!isOwner && (
        <ShareChoice
          value={scope}
          onChange={(next) => {
            setScope(next);
            changed();
          }}
        />
      )}
      {nameCheck.found && <NameCheckList check={nameCheck.found} />}
    </TemplateDialog>
  );
};

export default CopyUploadDialog;

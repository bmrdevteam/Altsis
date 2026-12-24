/**
 * @file 「템플릿으로 저장」 창(#2786): 이름과 공유 범위(나만 · 우리 학교)를 정해 저장한다.
 * 종류(kind)와 원본의 _id를 인자로 받아 보드 활동 화면과 학원 양식 화면이 함께 쓴다.
 */
import { FormEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import {
  TEMPLATE_SCOPES,
  TTemplate,
  TTemplateKind,
  TTemplateScope,
} from "types/template";
import style from "./template.module.scss";

/** 서버가 받는 이름 길이(controllers/templates.js) */
const TITLE_MAX = 120;

type Props = {
  kind: TTemplateKind;
  /** 원본의 _id(보드 활동이면 활동, 아니면 관리자 양식) */
  sourceId: string;
  defaultTitle: string;
  onSaved: (template: TTemplate) => void;
  onClose: () => void;
};

const TemplateSaveDialog = ({
  kind,
  sourceId,
  defaultTitle,
  onSaved,
  onClose,
}: Props) => {
  const { t } = useTranslation("common");
  const TemplateAPI = useTemplateAPI();
  const [title, setTitle] = useState(defaultTitle.slice(0, TITLE_MAX));
  const [scope, setScope] = useState<TTemplateScope>("private");
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const name = title.trim();
    if (!name || saving) return;
    setSaving(true);
    try {
      const { template } = await TemplateAPI.CTemplate({
        data: { kind, source: sourceId, title: name, scope },
      });
      onSaved(template);
    } catch (err) {
      ALERT_ERROR(err);
      if (alive.current) setSaving(false);
    }
  };

  return (
    <Popup
      title={t("template.saveTitle")}
      setState={(open: boolean) => {
        if (!open && !saving) onClose();
      }}
      closeBtn={!saving}
      style={{ maxWidth: "420px", width: "100%" }}
    >
      <form className={style.saveForm} onSubmit={save}>
        <div className={style.saveBar}>
          <button
            type="submit"
            className={style.primaryBtn}
            disabled={saving || !title.trim()}
          >
            {saving ? t("template.saving") : t("template.save")}
          </button>
        </div>
        <label className={style.fieldLabel} htmlFor="template-save-title">
          {t("template.name")}
        </label>
        <input
          id="template-save-title"
          className={style.search}
          value={title}
          maxLength={TITLE_MAX}
          autoFocus
          onChange={(e) => setTitle(e.target.value)}
        />
        <div className={style.fieldLabel} id="template-save-scope">
          {t("template.share")}
        </div>
        <div
          className={style.scopeGroup}
          role="radiogroup"
          aria-labelledby="template-save-scope"
        >
          {TEMPLATE_SCOPES.map((one) => (
            <button
              key={one}
              type="button"
              role="radio"
              aria-checked={scope === one}
              className={`${style.scopeBtn} ${scope === one ? style.scopeBtnOn : ""}`}
              onClick={() => setScope(one)}
            >
              {t(`template.scope.${one}`)}
            </button>
          ))}
        </div>
      </form>
    </Popup>
  );
};

export default TemplateSaveDialog;

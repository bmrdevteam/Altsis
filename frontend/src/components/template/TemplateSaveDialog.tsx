/**
 * @file 「템플릿으로 저장」 창(#2786): 이름과 나눔(나만 · 우리 학교 · 공개 요청)을 정해 저장한다.
 * 종류(kind)와 원본의 _id를 인자로 받아 보드 활동 화면과 학원 양식 화면이 함께 쓴다.
 * 보드 활동이면 분류(#2813: 고르기 창의 묶음)도 고른다. 고르지 않으면 「기타」다.
 * 「우리 학교」·「공개 요청」은 서버가 이름 검사(#2801)를 한다: 찾은 것이 있으면 보여 주고, 다시 누르면 그대로 저장한다.
 */
import { FormEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import {
  TEMPLATE_CATEGORIES,
  TTemplate,
  TTemplateCategory,
  TTemplateKind,
  TTemplateShare,
  sharingOf,
} from "types/template";
import NameCheckList, { useNameCheck } from "./NameCheck";
import ShareChoice from "./ShareChoice";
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
  const [share, setShare] = useState<TTemplateShare>("private");
  /** 분류는 보드 활동만 갖는다 */
  const hasCategory = kind === "boardActivity";
  const [category, setCategory] = useState<TTemplateCategory>("etc");
  const nameCheck = useNameCheck();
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
      const saved = await nameCheck.send((acceptNameCheck) =>
        TemplateAPI.CTemplate({
          data: {
            kind,
            source: sourceId,
            title: name,
            ...(hasCategory ? { category } : {}),
            ...sharingOf(share),
            acceptNameCheck,
          },
        }),
      );
      if (saved) onSaved(saved.template);
      else if (alive.current) setSaving(false);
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
            {saving
              ? t("template.saving")
              : nameCheck.found
                ? t("template.nameCheck.proceed")
                : t("template.save")}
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
          onChange={(e) => {
            setTitle(e.target.value);
            nameCheck.reset();
          }}
        />
        {hasCategory && (
          <>
            <label
              className={style.fieldLabel}
              htmlFor="template-save-category"
            >
              {t("template.categoryLabel")}
            </label>
            <select
              id="template-save-category"
              className={style.search}
              value={category}
              onChange={(e) => setCategory(e.target.value as TTemplateCategory)}
            >
              {TEMPLATE_CATEGORIES.map((one) => (
                <option key={one} value={one}>
                  {t(`template.category.${one}`)}
                </option>
              ))}
            </select>
          </>
        )}
        <ShareChoice
          value={share}
          onChange={(next) => {
            setShare(next);
            nameCheck.reset();
          }}
        />
        {nameCheck.found && <NameCheckList check={nameCheck.found} />}
      </form>
    </Popup>
  );
};

export default TemplateSaveDialog;

/**
 * @file 「템플릿으로 저장」 창(#2786): 이름과 공유 범위(나만 · 아카데미 · 전체)를 정해 저장한다.
 * 종류(kind)와 원본의 _id를 인자로 받아 보드 활동 화면과 학원 양식 화면이 함께 쓴다.
 * 보드 활동이면 분류(#2813: 고르기 창의 묶음)도 고른다. 고르지 않으면 「기타」다.
 * 보드(#2822)는 담을 활동·문서를 고르는 자리(children)와 고른 값(picks)을 부르는 쪽이 준다.
 * 「아카데미」·「전체」는 서버가 이름 검사(#2801)를 한다: 찾은 것이 있으면 보여 주고, 다시 누르면 그대로 저장한다.
 */
import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import {
  TBoardPicks,
  TEMPLATE_CATEGORIES,
  TTemplate,
  TTemplateCategory,
  TTemplateKind,
  TTemplateScope,
} from "types/template";
import NameCheckList, { useNameCheck } from "./NameCheck";
import ShareChoice from "./ShareChoice";
import style from "./template.module.scss";

/** 서버가 받는 이름 길이(controllers/templates.js) */
const TITLE_MAX = 120;

type Props = {
  kind: TTemplateKind;
  /** 원본의 _id(보드 활동이면 활동, 보드 문서면 문서, 보드면 보드, 아니면 관리자 양식) */
  sourceId: string;
  defaultTitle: string;
  /** 보드일 때 담을 활동·문서(#2822). null이면 아직 고를 것을 읽는 중이라 저장할 수 없다 */
  picks?: TBoardPicks | null;
  /** 공유 범위 아래에 놓을 것(보드: 담을 활동·문서 고르기) */
  children?: ReactNode;
  /** left: 템플릿에 담기지 않은 그림·첨부의 수 */
  onSaved: (template: TTemplate, left: number) => void;
  onClose: () => void;
};

const TemplateSaveDialog = ({
  kind,
  sourceId,
  defaultTitle,
  picks,
  children,
  onSaved,
  onClose,
}: Props) => {
  const { t } = useTranslation("common");
  const TemplateAPI = useTemplateAPI();
  const [title, setTitle] = useState(defaultTitle.slice(0, TITLE_MAX));
  const [scope, setScope] = useState<TTemplateScope>("private");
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
    if (!name || saving || picks === null) return;
    setSaving(true);
    try {
      const saved = await nameCheck.send((acceptNameCheck) =>
        TemplateAPI.CTemplate({
          data: {
            kind,
            source: sourceId,
            title: name,
            ...(hasCategory ? { category } : {}),
            scope,
            ...(picks || {}),
            acceptNameCheck,
          },
        }),
      );
      if (saved) onSaved(saved.template, saved.left);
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
            disabled={saving || !title.trim() || picks === null}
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
          value={scope}
          onChange={(next) => {
            setScope(next);
            nameCheck.reset();
          }}
        />
        {nameCheck.found && <NameCheckList check={nameCheck.found} />}
        {children}
      </form>
    </Popup>
  );
};

export default TemplateSaveDialog;

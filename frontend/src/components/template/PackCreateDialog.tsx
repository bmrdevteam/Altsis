/**
 * @file 「꾸러미 만들기」 창(#2791): 지금 학교의 설정에서 담을 것을 골라 한 묶음으로 저장한다.
 * 담을 것 고르기는 PackContentPicker가 한다(「템플릿 수정」의 「내용 바꾸기」와 함께 쓴다).
 * 공유 범위는 나만 · 아카데미 · 전체다(#2818: 학교 관리자가 「전체」로 바로 올린다).
 */
import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TTemplate, TTemplateContent, TTemplateScope } from "types/template";
import NameCheckList, { useNameCheck } from "./NameCheck";
import PackContentPicker, { TPackSource } from "./PackContentPicker";
import ShareChoice from "./ShareChoice";
import style from "./template.module.scss";

export type { TPackSourceForm, TPackSourceSeason } from "./PackContentPicker";

/** 서버가 받는 이름 길이(controllers/templates.js) */
const TITLE_MAX = 120;

type Props = TPackSource & {
  onSaved: (template: TTemplate) => void;
  onClose: () => void;
};

/** 꾸러미의 내용은 학교와 담을 것들이다(원본 하나가 아니다) */
type TPackContent = Extract<TTemplateContent, { school: string }>;

const PackCreateDialog = ({ onSaved, onClose, ...source }: Props) => {
  const { t } = useTranslation("common");
  const TemplateAPI = useTemplateAPI();
  const titleId = useId();
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState<TTemplateScope>("private");
  const [content, setContent] = useState<TPackContent | null>(null);
  const nameCheck = useNameCheck();
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  // 이름이나 담을 것이 바뀌면 앞서 찾은 이름 검사 결과는 맞지 않는다
  const resetNameCheck = nameCheck.reset;
  useEffect(() => resetNameCheck(), [title, content, resetNameCheck]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const name = title.trim();
    if (!name || !content || saving) return;
    setSaving(true);
    try {
      const saved = await nameCheck.send((acceptNameCheck) =>
        TemplateAPI.CPackTemplate({
          data: { title: name, scope, acceptNameCheck, ...content },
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
      title={t("template.pack.create")}
      setState={(open: boolean) => {
        if (!open && !saving) onClose();
      }}
      closeBtn={!saving}
      style={{ maxWidth: "520px", width: "100%" }}
    >
      <form className={`${style.saveForm} ${style.packForm}`} onSubmit={save}>
        <div className={style.saveBar}>
          <button
            type="submit"
            className={style.primaryBtn}
            disabled={saving || !title.trim() || !content}
          >
            {saving
              ? t("template.saving")
              : nameCheck.found
                ? t("template.nameCheck.proceed")
                : t("template.save")}
          </button>
        </div>
        <label className={style.fieldLabel} htmlFor={titleId}>
          {t("template.name")}
        </label>
        <input
          id={titleId}
          className={style.search}
          value={title}
          maxLength={TITLE_MAX}
          autoFocus
          onChange={(e) => setTitle(e.target.value)}
        />
        <ShareChoice
          value={scope}
          onChange={(next) => {
            setScope(next);
            nameCheck.reset();
          }}
        />
        {nameCheck.found && <NameCheckList check={nameCheck.found} />}
        <PackContentPicker
          {...source}
          onChange={(next) => setContent(next as TPackContent | null)}
        />
      </form>
    </Popup>
  );
};

export default PackCreateDialog;

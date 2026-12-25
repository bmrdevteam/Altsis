/**
 * @file 템플릿 미리 보기(#2813): 고른 템플릿의 이름·설명·특징 표시와 위쪽의 실행 단추들,
 * 본문의 두 보기(「응답 화면」: 응답자가 보는 모양 · 「칸 목록」)와 옆의 설정 요약(켜진 것만).
 * 꾸러미처럼 미리 보기를 따로 그리는 종류는 custom이 두 보기를 대신한다.
 * 좁은 화면에서는 아래에서 올라오는 판이 된다(모양은 showcase.module.scss).
 */
import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { TTemplate, TTemplatePreviewRow, TTemplateTrait } from "types/template";
import { TraitChips } from "./TemplateCard";
import { groupLabel, groupOf } from "./templateGroups";
import { traitSettingName } from "./templateTraits";
import style from "./showcase.module.scss";
import base from "./template.module.scss";

const VIEWS = ["look", "rows"] as const;
type TView = (typeof VIEWS)[number];

type Props = {
  template: TTemplate;
  /** 공유 범위 · 작성자 · 언어 · 버전 */
  meta: string;
  /** 본문을 아직 읽지 못했으면 false */
  loaded: boolean;
  traits: TTemplateTrait[];
  rows: TTemplatePreviewRow[];
  /** 「응답 화면」에 그릴 것. 없으면 「칸 목록」만 보인다 */
  look?: ReactNode;
  /** 두 보기 대신 그릴 것(꾸러미) */
  custom?: ReactNode;
  /** 위쪽 오른쪽의 실행 단추들(수정 · 내려받기 · 삭제 · 적용) */
  actions: ReactNode;
  onBack: () => void;
};

const Rows = ({ rows }: { rows: TTemplatePreviewRow[] }) => {
  const { t } = useTranslation("common");
  if (rows.length === 0)
    return <div className={base.empty}>{t("template.previewEmpty")}</div>;
  return (
    <ol className={base.rows}>
      {rows.map((row) => (
        <li key={row.key} className={base.row}>
          <span className={base.rowLabel}>{row.label}</span>
          {row.meta && <span className={base.rowMeta}>{row.meta}</span>}
        </li>
      ))}
    </ol>
  );
};

const TemplateDetail = ({
  template,
  meta,
  loaded,
  traits,
  rows,
  look,
  custom,
  actions,
  onBack,
}: Props) => {
  const { t } = useTranslation("common");
  const [view, setView] = useState<TView>("look");
  const shown: TView = look ? view : "rows";

  const renderBody = () => {
    if (!loaded)
      return <div className={base.empty}>{t("template.loading")}</div>;
    if (custom) return custom;
    return (
      <div className={style.detailBody}>
        <div className={style.viewPanel}>
          {look && (
            <div
              className={style.viewTabs}
              role="radiogroup"
              aria-label={t("template.view.name")}
            >
              {VIEWS.map((one) => (
                <button
                  key={one}
                  type="button"
                  role="radio"
                  aria-checked={shown === one}
                  className={`${style.viewTab} ${shown === one ? style.viewTabOn : ""}`}
                  onClick={() => setView(one)}
                >
                  {one === "look"
                    ? t(
                        template.kind === "boardActivity"
                          ? "template.view.look"
                          : "template.view.form",
                      )
                    : t("template.view.rows")}
                </button>
              ))}
            </div>
          )}
          {shown === "look" ? look : <Rows rows={rows} />}
        </div>
        {traits.length > 0 && (
          <aside className={style.settings} aria-label={t("template.settings")}>
            <h5 className={style.settingsTitle}>{t("template.settings")}</h5>
            <ul className={style.settingList}>
              {traits.map((trait) => (
                <li key={trait.key} className={style.setting}>
                  <span className={style.settingName}>
                    {traitSettingName(trait)}
                  </span>
                  {trait.detail && (
                    <span className={style.settingValue}>{trait.detail}</span>
                  )}
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    );
  };

  return (
    <section
      className={style.detail}
      data-group={groupOf(template)}
      aria-label={template.title}
    >
      <div className={base.previewBar}>
        <button
          type="button"
          className={`${base.textBtn} ${style.backBtn}`}
          onClick={onBack}
        >
          <Svg type="chevronLeft" width="16px" height="16px" />
          {t("template.back")}
        </button>
        <div className={base.previewActions}>{actions}</div>
      </div>
      <div className={style.detailHead}>
        <span className={style.groupTag}>{groupLabel(groupOf(template))}</span>
        <h4 className={style.detailTitle}>{template.title}</h4>
        {template.description && (
          <p className={style.detailDesc}>{template.description}</p>
        )}
        <TraitChips traits={traits} template={template} />
        <div className={base.itemMeta}>{meta}</div>
      </div>
      {renderBody()}
    </section>
  );
};

export default TemplateDetail;

/**
 * @file 템플릿 고르기 창의 첫 화면(#2813, 쇼케이스): 맨 위에 꾸러미 하나를 크게 소개하고, 아래에 묶음마다 이름과 카드 줄, 「모두 보기」.
 * 「모두 보기」를 누르면 그 묶음의 카드 전부를, 이름으로 찾으면 묶음 대신 찾은 카드들을 보여 준다.
 * 무엇을 보일지는 부르는 쪽(TemplatePicker)이 정해 준다. 여기서는 그리기만 한다.
 */
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { TTemplate, TTemplateGroup } from "types/template";
import { packContentsLine, packGroups } from "./packTemplates";
import { TTemplateSection, groupLabel } from "./templateGroups";
import style from "./showcase.module.scss";
import base from "./template.module.scss";

/** 묶음 줄에 놓는 카드 수. 더 있으면 「모두 보기」가 나온다 */
export const ROW_CARDS = 4;
/** 소개 띠 오른쪽에 놓는 종이 수와, 종이마다 적는 이름 수 */
const HERO_PAPERS = 3;
const HERO_PAPER_NAMES = 5;

type Props = {
  sections: TTemplateSection[];
  /** 크게 소개할 꾸러미. 없으면 소개 띠가 없다 */
  hero: TTemplate | null;
  /** 「모두 보기」로 펼친 묶음 */
  openGroup: TTemplateGroup | null;
  onOpenGroup: (group: TTemplateGroup | null) => void;
  /** 이름으로 찾은 결과. null이면 찾는 중이 아니다 */
  results: TTemplate[] | null;
  onSelect: (template: TTemplate) => void;
  renderCard: (template: TTemplate) => ReactNode;
};

const Cards = ({
  items,
  renderCard,
  label,
}: {
  items: TTemplate[];
  renderCard: Props["renderCard"];
  label: string;
}) => (
  <ul className={style.cardRow} aria-label={label}>
    {items.map((template) => (
      <li key={template._id}>{renderCard(template)}</li>
    ))}
  </ul>
);

const Hero = ({
  pack,
  onSelect,
}: {
  pack: TTemplate;
  onSelect: Props["onSelect"];
}) => {
  const { t } = useTranslation("common");
  const groups = packGroups(pack.peek);
  return (
    <section className={style.hero} data-group="pack" aria-label={pack.title}>
      <div className={style.heroText}>
        <span className={style.heroKind}>{t("template.pack.name")}</span>
        <h3 className={style.heroTitle}>{pack.title}</h3>
        <span className={style.heroSum}>{packContentsLine(pack.peek)}</span>
        <button
          type="button"
          className={style.heroBtn}
          onClick={() => onSelect(pack)}
        >
          {t("template.packContents")}
        </button>
      </div>
      <div className={style.heroPapers} aria-hidden="true">
        {groups.slice(0, HERO_PAPERS).map((group) => (
          <span key={group.part} className={style.heroPaper}>
            <span className={style.heroPaperTitle}>
              {t(`template.pack.part.${group.part}`)}
            </span>
            {group.names.slice(0, HERO_PAPER_NAMES).map((name) => (
              <span key={name} className={style.heroPaperLine}>
                {name}
              </span>
            ))}
          </span>
        ))}
      </div>
    </section>
  );
};

const TemplateShowcase = ({
  sections,
  hero,
  openGroup,
  onOpenGroup,
  results,
  onSelect,
  renderCard,
}: Props) => {
  const { t } = useTranslation("common");

  if (results)
    return results.length === 0 ? (
      <div className={base.empty}>{t("template.emptyFiltered")}</div>
    ) : (
      <Cards
        items={results}
        renderCard={renderCard}
        label={t("template.title")}
      />
    );

  const opened = sections.find((section) => section.group === openGroup);
  if (opened)
    return (
      <section
        className={style.section}
        data-group={opened.group}
        aria-label={groupLabel(opened.group)}
      >
        <div className={style.sectionHead}>
          <button
            type="button"
            className={`${base.textBtn} ${style.backBtn}`}
            onClick={() => onOpenGroup(null)}
          >
            <Svg type="chevronLeft" width="16px" height="16px" />
            {t("template.back")}
          </button>
          <h3 className={style.sectionTitle}>{groupLabel(opened.group)}</h3>
        </div>
        <Cards
          items={opened.items}
          renderCard={renderCard}
          label={groupLabel(opened.group)}
        />
      </section>
    );

  return (
    <>
      {hero && <Hero pack={hero} onSelect={onSelect} />}
      {sections.map((section) => (
        <section
          key={section.group}
          className={style.section}
          data-group={section.group}
          aria-label={groupLabel(section.group)}
        >
          <div className={style.sectionHead}>
            <h3 className={style.sectionTitle}>{groupLabel(section.group)}</h3>
            {section.items.length > ROW_CARDS && (
              <button
                type="button"
                className={`${base.textBtn} ${style.showAll}`}
                onClick={() => onOpenGroup(section.group)}
              >
                {t("template.showAll")}
              </button>
            )}
          </div>
          <Cards
            items={section.items.slice(0, ROW_CARDS)}
            renderCard={renderCard}
            label={groupLabel(section.group)}
          />
        </section>
      ))}
    </>
  );
};

export default TemplateShowcase;

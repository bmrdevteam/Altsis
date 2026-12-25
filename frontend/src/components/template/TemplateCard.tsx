/**
 * @file 템플릿 카드(#2813): 작은 미리 보기(실제 칸 이름이 보이는 종이 모양), 이름, 설명, 특징 표시, 사용 횟수, 작성자.
 * 묶음마다 색이 있다(#2818): 미리 보기 바탕과 특징 표시가 그 묶음의 색조를 쓴다(data-group).
 * 고르기 창의 묶음 줄·모두 보기·찾은 결과가 함께 쓴다. 좁은 화면에서는 그림이 왼쪽에 놓인 한 줄 카드가 된다.
 */
import { TTemplate, TTemplatePreviewRow, TTemplateTrait } from "types/template";
import { groupOf, useCountLabel } from "./templateGroups";
import { traitChipLabel } from "./templateTraits";
import style from "./showcase.module.scss";

/** 작은 미리 보기에 싣는 줄 수 */
const THUMB_ROWS = 3;

/** 종이 모양의 작은 미리 보기: 이름과 앞쪽 줄 몇 개. 꾸미는 그림이라 읽어 주지 않는다 */
export const TemplateThumb = ({
  title,
  rows,
}: {
  title: string;
  rows: TTemplatePreviewRow[];
}) => (
  <span className={style.thumb} aria-hidden="true">
    <span className={style.thumbPaper}>
      <span className={style.thumbTitle}>{title}</span>
      {rows.slice(0, THUMB_ROWS).map((row) => (
        <span key={row.key} className={style.thumbRow}>
          <span className={style.thumbLabel}>{row.label}</span>
          <span className={style.thumbBox} />
        </span>
      ))}
    </span>
  </span>
);

/** 특징 표시와 사용 횟수 한 줄. 둘 다 없으면 그리지 않는다 */
export const TraitChips = ({
  traits,
  template,
}: {
  traits: TTemplateTrait[];
  template: Pick<TTemplate, "useCount">;
}) => {
  const chips = traits.filter((trait) => trait.chip);
  const uses = useCountLabel(template);
  if (chips.length === 0 && !uses) return null;
  return (
    <span className={style.chips}>
      {chips.map((trait) => (
        <span key={trait.key} className={style.chip}>
          {traitChipLabel(trait)}
        </span>
      ))}
      {uses && <span className={style.uses}>{uses}</span>}
    </span>
  );
};

type Props = {
  template: TTemplate;
  rows: TTemplatePreviewRow[];
  traits: TTemplateTrait[];
  /** 공유 범위 · 작성자 · 언어 · 버전. 적을 것이 없으면 빈 글 */
  meta: string;
  selected: boolean;
  onSelect: (template: TTemplate) => void;
};

const TemplateCard = ({
  template,
  rows,
  traits,
  meta,
  selected,
  onSelect,
}: Props) => (
  <button
    type="button"
    className={`${style.card} ${selected ? style.cardSelected : ""}`}
    aria-current={selected}
    data-template-id={template._id}
    data-group={groupOf(template)}
    onClick={() => onSelect(template)}
  >
    <TemplateThumb title={template.title} rows={rows} />
    <span className={style.cardBody}>
      <span className={style.cardTitle}>{template.title}</span>
      {template.description && (
        <span className={style.cardDesc}>{template.description}</span>
      )}
      <TraitChips traits={traits} template={template} />
      {meta && <span className={style.cardMeta}>{meta}</span>}
    </span>
  </button>
);

export default TemplateCard;

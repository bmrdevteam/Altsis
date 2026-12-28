import i18n from "i18n";
import AnswerIcon from "./answerIcons";
import { showOpened } from "./PrepSection";
import card from "./ToneCard.module.scss";
import { TGuidelineItem } from "./types";

type Props = {
  items: TGuidelineItem[];
  selectedIds: string[];
  expandedId: string | null;
  loading?: boolean;
  loadingText?: string;
  emptyText: string;
  /** expanded 키 prefix (학습정보와 지침 id 충돌 방지) */
  expandKeyPrefix?: string;
  onToggleChecked: (id: string) => void;
  onToggleExpanded: (expandKey: string) => void;
};

/** 설정 카드의 지침·학습정보 고르기: 다른 줄과 같은 칩이고, 칩 끝의 화살표를 누르면 내용이 아래에 열린다. */
const GuidelinePicker = ({ items, selectedIds, expandedId, loading, loadingText = i18n.t("alter:guide.loading"), emptyText, expandKeyPrefix = "", onToggleChecked, onToggleExpanded }: Props) => {
  if (loading || !items.length) return <p className={card.pickNote}>{loading ? loadingText : emptyText}</p>;
  const keyOf = (item: TGuidelineItem) => `${expandKeyPrefix}${item._id}`;
  const opened = items.find((item) => item.content && keyOf(item) === expandedId);
  const bodyId = `${expandKeyPrefix}guideline-body`;
  return (
    <>
      <div className={`${card.chips} ${card.chipsMany}`}>
        {items.map((item) => (
          <span key={item._id} className={`${card.chip} ${card.split}`}>
            <input id={`guideline-${keyOf(item)}`} type="checkbox" checked={selectedIds.includes(item._id)} onChange={() => onToggleChecked(item._id)} />
            <label htmlFor={`guideline-${keyOf(item)}`}>{item.title}</label>
            {item.content ? (
              <button type="button" aria-label={i18n.t("alter:guide.contentNamed", { title: item.title })} aria-expanded={item === opened} aria-controls={bodyId} onClick={(event) => {
                  onToggleExpanded(keyOf(item));
                  if (item !== opened) showOpened(event, bodyId);
                }}>
                <AnswerIcon name={item === opened ? "up" : "down"} size={18} />
              </button>
            ) : null}
          </span>
        ))}
      </div>
      {opened ? (
        <div id={bodyId} className={card.paper} role="region" aria-label={opened.title} tabIndex={0}>
          {opened.content}
        </div>
      ) : null}
    </>
  );
};

export default GuidelinePicker;

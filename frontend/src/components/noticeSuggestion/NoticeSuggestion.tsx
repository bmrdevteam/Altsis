import Svg from "assets/svg/Svg";
import AlterStarIcon from "layout/navbar/AlterStarIcon";
import { suggestionLabel, type TNoticeSuggestion } from "utils/noticeSuggestion";
import style from "./NoticeSuggestion.module.scss";

type Props = {
  suggestion?: TNoticeSuggestion;
  busy?: boolean;
  onStart: () => void;
};

/** 알림 줄 아래의 Alter 제안 단추. 이미 했으면 한 일을 보인다. */
const NoticeSuggestion = ({ suggestion, busy = false, onStart }: Props) => {
  if (!suggestion) return null;
  const label = suggestionLabel(suggestion);
  if (suggestion.done) {
    return (
      <span className={style.done}>
        <Svg type="check" width="12px" height="12px" />
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={style.start}
      disabled={busy}
      aria-busy={busy}
      onClick={(e) => {
        e.stopPropagation(); // 알림 줄을 누르면 그 화면으로 간다
        onStart();
      }}
    >
      <AlterStarIcon size={14} state={busy ? "working" : "idle"} />
      {label}
    </button>
  );
};

export default NoticeSuggestion;

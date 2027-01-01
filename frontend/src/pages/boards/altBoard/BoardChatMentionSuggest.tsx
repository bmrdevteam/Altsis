import i18n from "i18n";
import { avatarFallback, profileSrc } from "utils/avatarFallback";
import { shownLoginId } from "utils/personId";
import type { TMentionCandidate } from "./useMentionSuggest";
import style from "./boardChatWorkspace.module.scss";

type Props = {
  list: TMentionCandidate[];
  /** 지금 고를 줄 (Enter를 누르면 들어갈 사람) */
  active: number;
  onPick: (candidate: TMentionCandidate) => void;
};

/** 입력 중 "@"를 치면 입력창 위에 뜨는 사람 목록 */
const BoardChatMentionSuggest = ({ list, active, onPick }: Props) => {
  if (list.length === 0) return null;
  return (
    <div className={style.mention_suggest} role="listbox" aria-label={i18n.t("boards:chat.mentionAria")}>
      {list.map((c, i) => (
        <button
          key={c.user}
          type="button"
          role="option"
          aria-selected={i === active}
          tabIndex={-1}
          className={`${style.mention_option} ${i === active ? style.mention_active : ""}`}
          // 입력창 포커스를 빼앗지 않게 mousedown에서 고른다
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(c);
          }}
        >
          <img
            src={profileSrc(c.profile, c.userName, c.user)}
            alt=""
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = avatarFallback(c.userName, c.user);
            }}
          />
          <span className={style.mention_name}>{c.userName}</span>
          <span className={style.mention_id}>{shownLoginId(c)}</span>
        </button>
      ))}
    </div>
  );
};

export default BoardChatMentionSuggest;

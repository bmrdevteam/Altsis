import i18n from "i18n";
import { avatarFallback, profileSrc } from "utils/avatarFallback";
import style from "./boardChatWorkspace.module.scss";

export type TMentionCandidate = {
  user: string;
  userId: string;
  userName: string;
  profile?: string;
};

type Props = {
  query: string;
  candidates: TMentionCandidate[];
  onPick: (candidate: TMentionCandidate) => void;
};

/** 입력 중 "@"를 치면 입력창 위에 뜨는 사람 목록 */
const BoardChatMentionSuggest = ({ query, candidates, onPick }: Props) => {
  const q = query.toLowerCase();
  const list = candidates
    .filter(
      (c) =>
        !q ||
        c.userName.toLowerCase().includes(q) ||
        c.userId.toLowerCase().includes(q)
    )
    .slice(0, 6);
  if (list.length === 0) return null;
  return (
    <div className={style.mention_suggest} role="listbox" aria-label={i18n.t("boards:chat.mentionAria")}>
      {list.map((c) => (
        <button
          key={c.user}
          type="button"
          role="option"
          aria-selected={false}
          className={style.mention_option}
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
          <span className={style.mention_id}>{c.userId}</span>
        </button>
      ))}
    </div>
  );
};

export default BoardChatMentionSuggest;

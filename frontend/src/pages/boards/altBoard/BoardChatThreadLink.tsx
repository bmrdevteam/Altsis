import i18n from "i18n";
import { TChatMessage, TChatParticipant } from "types/chat";
import Svg from "assets/svg/Svg";
import { avatarFallback, profileSrc } from "utils/avatarFallback";
import { formatTime } from "./boardChatFormat";
import th from "./boardChatThread.module.scss";

/** 스레드 표시에 겹쳐 보이는 답글 단 사람 사진 수 */
const MAX_REPLIER_FACES = 3;

/** 답글 단 사람 id(최근 순)를 방 멤버 사진으로 바꾼다. 방을 나간 사람은 뺀다. */
export const replierFaces = (
  repliers: string[] | undefined,
  participants: TChatParticipant[]
) =>
  (repliers || [])
    .map((id) => participants.find((p) => String(p.user) === String(id)))
    .filter((p): p is TChatParticipant => !!p)
    .slice(0, MAX_REPLIER_FACES);

/** 원글 아래: 답글 단 사람 사진 + "답글 3개" + 시간 + › (답글이 없으면 안 보인다) */
export const BoardChatThreadLink = ({
  message,
  participants = [],
  onOpen,
}: {
  message: TChatMessage;
  participants?: TChatParticipant[];
  onOpen: () => void;
}) => {
  if (!message.threadReplyCount) return null;
  const faces = replierFaces(message.threadRepliers, participants);
  return (
    <button type="button" className={th.thread_link} onClick={onOpen}>
      {faces.length ? (
        <span className={th.thread_link_faces} aria-hidden>
          {faces.map((p) => (
            <img
              key={String(p.user)}
              src={profileSrc(p.profile, p.userName, p.user)}
              alt=""
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = avatarFallback(p.userName, p.user);
              }}
            />
          ))}
        </span>
      ) : (
        <Svg type="forum" width="16px" height="16px" />
      )}
      <span className={th.thread_link_count}>{i18n.t(message.threadReplyCount === 1 ? "boards:chat.thread.countOne" : "boards:chat.thread.countMany", { n: message.threadReplyCount })}</span>
      {message.threadLastReplyAt ? (
        <span className={th.thread_link_time}>{formatTime(message.threadLastReplyAt)}</span>
      ) : null}
      <span className={th.thread_link_chevron} aria-hidden>
        ›
      </span>
    </button>
  );
};

export default BoardChatThreadLink;

import Svg from "assets/svg/Svg";
import BoardChatTile from "layout/navbar/chatUi/BoardChatTile";
import { BOARD_CHAT_ICONS } from "utils/boardChatIcon";
import style from "./boardChatIconPicker.module.scss";

type Props = {
  boardId?: string;
  boardName: string;
  coverColor?: string;
  coverImage?: string;
  /** "" 이면 자동 */
  value: string;
  onChange: (icon: string) => void;
};

/**
 * 보드 설정 › 채팅 설정의 "채팅 아이콘". 자동(표지 이미지 또는 보드 색 + 첫 글자)과
 * 앱 아이콘 몇 개 중에서 고른다. 색은 보드 표지 색을 따른다.
 */
const BoardChatIconPicker = ({ boardId, boardName, coverColor, coverImage, value, onChange }: Props) => (
  <div className={style.picker}>
    <div className={style.head}>
      <BoardChatTile
        boardId={boardId}
        boardName={boardName}
        coverColor={coverColor}
        coverImage={coverImage}
        chatIcon={value || null}
        size={40}
      />
      <div>
        <div className={style.title}>채팅 아이콘</div>
        <div className={style.hint}>메시지 목록에 보이는 아이콘이에요. 색은 보드 표지 색을 따라요.</div>
      </div>
    </div>
    <div className={style.options} role="radiogroup" aria-label="채팅 아이콘">
      <button
        type="button"
        role="radio"
        aria-checked={!value}
        className={`${style.option} ${style.auto} ${!value ? style.selected : ""}`}
        onClick={() => onChange("")}
      >
        자동
      </button>
      {BOARD_CHAT_ICONS.map((icon) => (
        <button
          key={icon}
          type="button"
          role="radio"
          aria-checked={value === icon}
          aria-label={`${icon} 아이콘`}
          className={`${style.option} ${value === icon ? style.selected : ""}`}
          onClick={() => onChange(icon)}
        >
          <Svg type={icon} width="18px" height="18px" />
        </button>
      ))}
    </div>
  </div>
);

export default BoardChatIconPicker;

import { useState, type CSSProperties } from "react";
import Svg from "assets/svg/Svg";
import { resolveBoardCoverColor } from "utils/boardCoverColor";
import { boardInitial, isBoardChatIcon } from "utils/boardChatIcon";
import style from "./boardChatTile.module.scss";

type Props = {
  /** 보드 id (색을 정하지 않은 보드의 색을 고르는 씨앗) */
  boardId?: string;
  boardName?: string;
  coverColor?: string | null;
  coverImage?: string | null;
  chatIcon?: string | null;
  /** 한 변 길이(px) */
  size?: number;
  className?: string;
};

/**
 * 메시지 목록의 보드 채팅 아이콘. 사람 사진(동그라미)과 구분되게 둥근 네모로 그린다.
 * 보드 설정에서 고른 아이콘 → 표지 이미지 → 보드 색 위 이름 첫 글자 순서로 쓴다.
 */
const BoardChatTile = ({ boardId, boardName, coverColor, coverImage, chatIcon, size = 40, className }: Props) => {
  const color = resolveBoardCoverColor(coverColor, boardId || boardName || "board");
  const icon = isBoardChatIcon(chatIcon) ? chatIcon : null;
  const box = { "--tile-size": `${size}px`, backgroundColor: color } as CSSProperties;
  const classes = `${style.tile} ${className || ""}`;
  // 표지 이미지를 못 불러오면 첫 글자로 돌아간다
  const [brokenImage, setBrokenImage] = useState<string | null>(null);
  if (!icon && coverImage && brokenImage !== coverImage) {
    return (
      <img className={classes} style={box} src={coverImage} alt="" aria-hidden
        data-testid="board-chat-tile" onError={() => setBrokenImage(coverImage)} />
    );
  }
  return (
    <span className={classes} style={box} aria-hidden data-testid="board-chat-tile">
      {icon ? (
        <Svg type={icon} width={`${Math.round(size * 0.55)}px`} height={`${Math.round(size * 0.55)}px`} />
      ) : (
        boardInitial(boardName)
      )}
    </span>
  );
};

export default BoardChatTile;

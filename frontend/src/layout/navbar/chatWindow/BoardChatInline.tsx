import i18n from "i18n";
import { useEffect, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";
import { TBoard } from "types/board";
import { TChatRoom } from "types/chat";
import BoardChatContainer from "pages/boards/altBoard/BoardChatContainer";
import style from "../chat.module.scss";

type Props = {
  /** 상단바 보드 채팅 목록에서 고른 방(board, _id가 있어야 한다) */
  boardRoom: TChatRoom;
};

/**
 * 메시지 창 안에 보드 채팅을 그대로 띄운다. 보드 화면으로 옮겨 가지 않아도 되고,
 * 왼쪽 목록에서 다른 보드 채팅으로 바로 바꿀 수 있다.
 */
const BoardChatInline = ({ boardRoom }: Props) => {
  const { BoardAPI } = useAPIv2();
  const [board, setBoard] = useState<TBoard | null>(null);
  const [failed, setFailed] = useState(false);
  const boardId = boardRoom.board;

  useEffect(() => {
    if (!boardId) return;
    let cancelled = false;
    setBoard(null);
    setFailed(false);
    BoardAPI.RBoard({ params: { _id: boardId } })
      .then(({ board: loaded }) => {
        if (!cancelled) setBoard(loaded);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs are unstable
  }, [boardId]);

  if (failed) {
    return <div className={style.board_inline_status}>{i18n.t("common:msgr.boardLoadFailed")}</div>;
  }
  if (!board) {
    return <div className={style.board_inline_status}>{i18n.t("common:msgr.boardChatLoading")}</div>;
  }
  return (
    <div className={style.board_inline}>
      <BoardChatContainer key={board._id} board={board} initialRoomId={boardRoom._id} inPanel />
    </div>
  );
};

export default BoardChatInline;

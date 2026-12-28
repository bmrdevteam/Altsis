/**
 * 지금 화면에서 반영할 수 없는 초안 아래에 붙는 줄.
 * 보드를 고르면 그 보드의 새 활동(또는 새 글) 화면으로 옮겨 초안을 채운다. 저장은 선생님이 누른다.
 */
import i18n from "i18n";
import { useEffect, useMemo, useState } from "react";
import style from "../Alter.module.scss";
import {
  TBoardLike,
  TDraftDestinationKind,
  destinationPlace,
  initialBoardId,
} from "./draftDestination";

type Props = {
  kind: TDraftDestinationKind;
  /** 초안을 요청한 사용자 문장. 보드 이름을 찾는 데 쓴다. */
  request: string;
  loadBoards: () => Promise<TBoardLike[]>;
  /** 지금 열어 둔 보드 */
  openBoardId?: string;
  onGo: (board: TBoardLike) => void;
  disabled?: boolean;
};

const DraftDestinationRow = ({ kind, request, loadBoards, openBoardId, onGo, disabled }: Props) => {
  const [boards, setBoards] = useState<TBoardLike[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [boardId, setBoardId] = useState("");

  useEffect(() => {
    let alive = true;
    loadBoards()
      .then((list) => {
        if (!alive) return;
        const active = (list || []).filter((board) => board?.isActive !== false);
        setBoards(active);
        setBoardId(initialBoardId(active, request, openBoardId));
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [loadBoards, request, openBoardId]);

  const selected = useMemo(
    () => (boards || []).find((board) => board._id === boardId) || null,
    [boards, boardId]
  );

  if (failed) {
    return (
      <div className={style.destinationRow}>
        {i18n.t(`alter:destination.failed.${destinationPlace(kind)}`)}
      </div>
    );
  }
  if (!boards) {
    return <div className={style.destinationRow}>{i18n.t("alter:destination.finding")}</div>;
  }
  if (!boards.length) {
    return (
      <div className={style.destinationRow}>
        {i18n.t("alter:destination.none")}
      </div>
    );
  }

  return (
    <div className={style.destinationRow}>
      <span>{i18n.t("alter:destination.where")}</span>
      <select
        aria-label={i18n.t("alter:destination.boardAria")}
        value={boardId}
        onChange={(event) => setBoardId(event.target.value)}
        disabled={disabled}
      >
        {!boardId && <option value="">{i18n.t("alter:destination.pick")}</option>}
        {boards.map((board) => (
          <option key={board._id} value={board._id}>
            {board.name || i18n.t("alter:destination.unnamed")}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={style.inlinePrimary}
        disabled={disabled || !selected}
        onClick={() => selected && onGo(selected)}
      >
        {i18n.t(`alter:destination.go.${destinationPlace(kind)}`)}
      </button>
    </div>
  );
};

export default DraftDestinationRow;

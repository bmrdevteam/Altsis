/**
 * 지금 화면에서 반영할 수 없는 초안 아래에 붙는 줄.
 * 보드를 고르면 그 보드의 새 활동(또는 새 글) 화면으로 옮겨 초안을 채운다. 저장은 선생님이 누른다.
 */
import { useEffect, useMemo, useState } from "react";
import style from "../Alter.module.scss";
import {
  TBoardLike,
  TDraftDestinationKind,
  destinationLabel,
  initialBoardId,
} from "./draftDestination";
import { particle, withParticle } from "utils/koParticle";

type Props = {
  kind: TDraftDestinationKind;
  /** 초안을 요청한 사용자 문장. 보드 이름을 찾는 데 쓴다. */
  request: string;
  loadBoards: () => Promise<TBoardLike[]>;
  onGo: (board: TBoardLike) => void;
  disabled?: boolean;
};

const DraftDestinationRow = ({ kind, request, loadBoards, onGo, disabled }: Props) => {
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
        setBoardId(initialBoardId(active, request));
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [loadBoards, request]);

  const selected = useMemo(
    () => (boards || []).find((board) => board._id === boardId) || null,
    [boards, boardId]
  );

  if (failed) {
    return (
      <div className={style.destinationRow}>
        보드 목록을 불러오지 못했어요. 보드 → 활동에서 「{destinationLabel(kind)}」{particle(destinationLabel(kind), "을/를")} 연 뒤 다시 반영해 주세요.
      </div>
    );
  }
  if (!boards) {
    return <div className={style.destinationRow}>이 초안을 넣을 보드를 찾는 중…</div>;
  }
  if (!boards.length) {
    return (
      <div className={style.destinationRow}>
        이 초안을 넣을 수 있는 보드가 없어요. 보드를 먼저 만든 뒤 다시 요청해 주세요.
      </div>
    );
  }

  return (
    <div className={style.destinationRow}>
      <span>넣을 곳:</span>
      <select
        aria-label="초안을 넣을 보드"
        value={boardId}
        onChange={(event) => setBoardId(event.target.value)}
        disabled={disabled}
      >
        {!boardId && <option value="">보드를 고르세요</option>}
        {boards.map((board) => (
          <option key={board._id} value={board._id}>
            {board.name || "이름 없는 보드"}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={style.inlinePrimary}
        disabled={disabled || !selected}
        onClick={() => selected && onGo(selected)}
      >
        {`${withParticle(destinationLabel(kind), "으로/로")} 이동해 채우기`}
      </button>
    </div>
  );
};

export default DraftDestinationRow;

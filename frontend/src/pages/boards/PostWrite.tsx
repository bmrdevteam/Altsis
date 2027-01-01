import { useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import PostCreate from "./PostCreate";

/**
 * 문서를 쓰는 화면(새 문서·고치기 주소가 함께 쓴다). 다른 보드·문서나 새 문서로 옮기면 새로 열어 앞 화면에 쓰던 것이 남지 않는다.
 * 새 문서를 처음 저장했을 때만 화면(실행 취소, 「…에 저장함」)을 그대로 두고 주소를 고치기 주소로 바꾼다.
 */
const PostWrite = () => {
  const { boardId, postId } = useParams();
  const navigate = useAppNavigate();
  const [shown, setShown] = useState({ boardId, postId, turn: 0 });
  /** 지금 열린 화면에서 처음 저장해 생긴 문서 */
  const made = useRef<string>();

  if (shown.boardId !== boardId || shown.postId !== postId) {
    const stays = shown.boardId === boardId && !!postId && postId === made.current;
    setShown({ boardId, postId, turn: stays ? shown.turn : shown.turn + 1 });
    return null;
  }
  return (
    <PostCreate
      key={shown.turn}
      onCreated={(id) => {
        made.current = id;
        navigate(`/boards/${boardId}/edit/${id}`, { replace: true });
      }}
    />
  );
};

export default PostWrite;

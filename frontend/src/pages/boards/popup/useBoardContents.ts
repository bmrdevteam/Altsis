/** 한 보드의 활동(웹앱 활동은 템플릿에 담기지 않아 뺀다)과 문서. 읽는 중이면 null */
import { useEffect, useState } from "react";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TAltForm } from "types/altForm";
import { TPost } from "types/post";
import { readAllPosts } from "utils/allPosts";

export type TBoardContents = { forms: TAltForm[]; posts: TPost[] };

const useBoardContents = (boardId: string): TBoardContents | null => {
  const { AltFormAPI, PostAPI } = useAPIv2();
  const [found, setFound] = useState<
    ({ boardId: string } & TBoardContents) | null
  >(null);

  useEffect(() => {
    if (!boardId) return undefined;
    let alive = true;
    Promise.all([
      AltFormAPI.RAltForms({ query: { board: boardId } }),
      readAllPosts(PostAPI.RPosts, { board: boardId }),
    ])
      .then(([{ forms }, posts]) => {
        if (!alive) return;
        setFound({
          boardId,
          forms: (forms || []).filter((form) => form.kind !== "app"),
          posts,
        });
      })
      .catch((err) => {
        if (!alive) return;
        ALERT_ERROR(err);
        setFound({ boardId, forms: [], posts: [] });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 보드가 바뀔 때만 다시 읽는다
  }, [boardId]);

  return found?.boardId === boardId ? found : null;
};

export default useBoardContents;

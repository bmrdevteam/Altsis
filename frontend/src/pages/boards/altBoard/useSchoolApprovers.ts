import { useEffect, useState } from "react";
import type { TAltForm } from "types/altForm";
import { useFormSource } from "./formSource";

/** 활동을 만드는 화면에서 결재자 범위가 「학교」일 때의 후보. 저장하기 전에도 고를 수 있게 따로 읽는다 */
const useSchoolApprovers = (boardId: string, on: boolean) => {
  const { AltFormAPI } = useFormSource();
  const [people, setPeople] = useState<TAltForm["schoolApprovers"]>();
  useEffect(() => {
    if (!on || !boardId) return;
    let alive = true;
    AltFormAPI.RSchoolApprovers({ query: { board: boardId } })
      .then(({ users }) => alive && setPeople(users))
      .catch(() => undefined); // 못 읽으면 보드에서만 고른다
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 켜거나 보드가 바뀔 때만 읽는다
  }, [boardId, on]);
  return on ? people : undefined;
};

export default useSchoolApprovers;

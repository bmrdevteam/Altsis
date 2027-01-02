/** 내가 결재할 문서 신청 수. 신청하거나 취소하면 recount로 다시 센다(#2536). */
import useDocIssueAPI from "hooks/useDocIssueAPI";
import { useCallback, useEffect, useState } from "react";

const useApprovalCount = (school: string | undefined, enabled: boolean, refreshKey: number) => {
  const { RDocRequests } = useDocIssueAPI();
  const [count, setCount] = useState(0);

  const recount = useCallback(() => {
    if (!enabled || !school) return;
    RDocRequests({ view: "todo", school })
      .then((list) => setCount(list.length))
      .catch(() => setCount(0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, school]);

  useEffect(recount, [recount, refreshKey]);

  return [count, setCount, recount] as const;
};

export default useApprovalCount;

import { useEffect, useState } from "react";
import type { TAlterAsk } from "contexts/alterPending";

type Props = {
  /** 패널이 열려 있을 때만 넘긴다 */
  ask: TAlterAsk | null;
  clear: () => void;
  startNew: () => void;
  run: (ask: TAlterAsk) => void;
};

/**
 * 패널 밖에서 넘긴 부탁을 새 대화로 보낸다. 새 대화로 비운 상태가 그려진 다음에 보내야
 * 앞 대화의 말과 id가 이 부탁에 딸려 가지 않으므로 두 번에 나눈다.
 */
const usePendingAsk = ({ ask, clear, startNew, run }: Props) => {
  const [ready, setReady] = useState<TAlterAsk | null>(null);
  useEffect(() => {
    if (!ask) return;
    clear();
    startNew();
    setReady(ask);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 부탁이 올 때 한 번만
  }, [ask]);
  useEffect(() => {
    if (!ready) return;
    setReady(null);
    run(ready);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 비운 화면이 그려진 뒤 한 번만
  }, [ready]);
};

export default usePendingAsk;

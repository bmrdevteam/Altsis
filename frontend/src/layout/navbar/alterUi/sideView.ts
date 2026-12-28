import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState, type Dispatch, type SetStateAction } from "react";

/**
 * Alter 전체 화면의 옆 칸. 결과 카드를 누르면 내용이 대화 옆에 열린다(시안 「새 Alter」).
 * 칸은 하나라, 다른 결과를 열면 앞의 것이 닫힌다. 칸이 없는 창(작은 창·휴대폰)에서는 화면 전체에 연다.
 */
type TSide = {
  /** 내용을 그려 넣을 자리. 없으면 옆 칸이 없는 창이다. */
  host: HTMLElement | null;
  owner: string | null;
  setOwner: Dispatch<SetStateAction<string | null>>;
};

export const SideViewContext = createContext<TSide>({ host: null, owner: null, setOwner: () => undefined });

/** 패널이 들고 있는 옆 칸: 자리를 ref로 달고, value를 카드들에게 내려 준다. */
export const useSideHost = () => {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [owner, setOwner] = useState<string | null>(null);
  const value = useMemo(() => ({ host, owner, setOwner }), [host, owner]);
  return { value, setHost, busy: !!host && !!owner };
};

/** 카드 하나가 여는 내용. host가 있으면 그 자리에, 없으면 화면 전체에 그린다. */
export const useSideView = () => {
  const id = useId();
  const { host, owner, setOwner } = useContext(SideViewContext);
  const [alone, setAlone] = useState(false);
  // 카드가 사라지면(다른 대화를 열면) 옆 칸도 비운다.
  useEffect(() => () => setOwner((now) => (now === id ? null : now)), [id, setOwner]);
  const open = host ? owner === id : alone;
  const setOpen = useCallback(
    (next: boolean) => {
      if (host) setOwner(next ? id : null);
      else setAlone(next);
    },
    [host, id, setOwner]
  );
  return { host, open, setOpen };
};

/**
 * 자료 목록(#2386)에서 고른 조건(범위·종류·검색어).
 * remember면 조건을 주소에 담아 둔다. 줄을 눌러 응답·글·채팅방으로 갔다가 뒤로 돌아오면
 * 화면이 새로 그려지는데, 그때 주소에서 다시 읽어 같은 목록을 보여 준다.
 */
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  EMPTY_FILTER,
  TKindFilter,
  readFilter,
  writeFilter,
} from "./materialView";

const SEARCH_DELAY_MS = 300;

const useMaterialFilter = (remember: boolean) => {
  const location = useLocation();
  const navigate = useNavigate();
  // 처음 그릴 때의 주소에서 한 번만 읽는다. 그 뒤로는 이 화면의 조건이 주소를 따라가게 한다.
  const [initial] = useState(() =>
    remember ? readFilter(location.search) : EMPTY_FILTER,
  );
  const [wide, setWide] = useState(initial.wide);
  const [board, setBoard] = useState(initial.board);
  const [kind, setKind] = useState<TKindFilter>(initial.kind);
  const [search, setSearch] = useState(initial.q);
  /** 조회에 쓰는 검색어. 입력이 멈춘 뒤에 따라온다. */
  const [q, setQ] = useState(initial.q);

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  // 주소를 고칠 때는 "지금" 주소를 기준으로 한다(탭 이동 등으로 그사이 바뀌었을 수 있다).
  const liveLocation = useRef(location);
  liveLocation.current = location;

  useEffect(() => {
    if (!remember) return;
    const now = liveLocation.current;
    const next = writeFilter(now.search, { wide, board, kind, q });
    if (next === now.search) return;
    navigate(`${now.pathname}${next}${now.hash}`, {
      replace: true,
      state: now.state,
    });
  }, [remember, wide, board, kind, q, navigate]);

  return {
    wide,
    setWide,
    board,
    setBoard,
    kind,
    setKind,
    search,
    setSearch,
    q,
  };
};

export default useMaterialFilter;

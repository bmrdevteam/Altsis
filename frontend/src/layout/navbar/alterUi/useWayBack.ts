/**
 * Alter가 화면을 옮겼으면 떠난 화면으로 돌아가는 단추를 옮겨 간 화면에서만 보인다(시안 「← 캘린더」).
 * 사용자가 스스로 다른 화면으로 가면 단추는 사라진다.
 */
import { useState } from "react";

type Place = { pathname: string; search: string; hash: string };
type Way = { path: string; name: string; at: string };

const useWayBack = (here: Place) => {
  const [way, setWay] = useState<Way | null>(null);
  return {
    /** 옮기기 바로 전에 부른다. name은 떠나는 화면의 이름(화면 언어) */
    leave: (to: string, name: string) => setWay({ path: `${here.pathname}${here.search}${here.hash}`, name, at: to.split(/[?#]/)[0] }),
    /** 돌아갈 곳. 옮겨 간 화면이 아니면 null */
    back: way && here.pathname.endsWith(way.at) && way.path.split(/[?#]/)[0] !== here.pathname ? { path: way.path, name: way.name } : null,
  };
};

export default useWayBack;

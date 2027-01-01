import { useLocation } from "react-router-dom";
import { useAppNavigate } from "./useAppNavigate";
import { useAppPrefix } from "./useAppPrefix";

/** 한글 주소는 브라우저가 읽을 때와 옮길 때 적히는 모양이 달라 풀어서 견준다. */
const plain = (url: string) => {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
};

/**
 * 메뉴를 눌러 화면을 여는 이동. 보던 화면을 방문 기록에 남겨 「뒤로」로 돌아가게 한다.
 * 이미 그 화면이면 같은 칸이 쌓이지 않게 자리만 바꾼다(링크를 누를 때와 같다).
 */
export const useMenuNavigate = () => {
  const navigate = useAppNavigate();
  const prefix = useAppPrefix();
  const { pathname, search, hash } = useLocation();
  const here = plain(pathname + search + hash);
  return (path: string) => navigate(path, { replace: here === plain(path) || here === plain(`${prefix}${path}`) });
};

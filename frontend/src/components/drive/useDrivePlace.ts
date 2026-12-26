/** 자리와 폴더를 주소에 담고 읽는다. 뒤로 가기·새로 고침·링크가 같은 곳을 열게 한다. */
import { useCallback, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { readPlace, TDrivePlace, writePlace } from "./driveView";

const useDrivePlace = () => {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const place = useMemo(() => readPlace(search), [search]);
  const go = useCallback(
    (next: Partial<TDrivePlace>, options?: { replace?: boolean }) =>
      navigate(`${pathname}${writePlace(search, next)}${hash}`, options),
    [navigate, pathname, search, hash],
  );
  return { place, go };
};

export default useDrivePlace;

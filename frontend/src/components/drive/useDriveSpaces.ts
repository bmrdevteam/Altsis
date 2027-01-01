/**
 * 볼 수 있는 자리(내 자료·보드 자료). null이면 아직 읽는 중이다.
 * 지금 연 보드가 목록에 없으면(학교 관리자가 구성원이 아닌 보드를 주소로 연 경우 등) 그 보드도 읽어 더한다.
 */
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveSpace } from "types/drive";
import { MY_SPACE } from "./driveView";

/** @param opened 지금 연 자리. 자리를 보고 있지 않으면 빈 글 */
const useDriveSpaces = (opened: string) => {
  const { currentSchool, currentSeason } = useAuth();
  const [listed, setSpaces] = useState<TDriveSpace[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [extra, setExtra] = useState<TDriveSpace | null>(null);
  const school = currentSchool?._id;
  const season = currentSeason?._id;
  useEffect(() => {
    let live = true;
    setFailed(false);
    DriveAPI.RSpaces({ school, season })
      .then(({ me, boards }) => live && setSpaces([...(me ? [me] : []), ...boards]))
      .catch((err) => {
        if (!live) return;
        setSpaces([]);
        setFailed(true);
        ALERT_ERROR(err);
      });
    return () => {
      live = false;
    };
  }, [school, season, tries]);

  const missing = listed && opened && opened !== MY_SPACE && !listed.some(({ id }) => id === opened) ? opened : "";
  useEffect(() => {
    if (!missing) return undefined;
    let live = true;
    DriveAPI.RSpace(missing)
      .then((space) => live && setExtra(space))
      // 볼 수 없는 보드라는 안내는 폴더 화면이 한다.
      .catch(() => live && setExtra(null));
    return () => {
      live = false;
    };
  }, [missing]);

  const spaces = useMemo(() => (listed && missing && extra?.id === missing ? [...listed, extra] : listed), [listed, missing, extra]);
  /** 자리를 다시 읽는다. 읽는 동안은 「불러오는 중」이다. */
  const reload = () => {
    setSpaces(null);
    setTries((n) => n + 1);
  };
  return { spaces, failed, reload, scope: { school, season } };
};

export default useDriveSpaces;

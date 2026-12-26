/** 볼 수 있는 자리(내 자료·보드 자료). null이면 아직 읽는 중이다. */
import { useEffect, useState } from "react";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveSpace } from "types/drive";

const useDriveSpaces = () => {
  const { currentSchool, currentSeason } = useAuth();
  const [spaces, setSpaces] = useState<TDriveSpace[] | null>(null);
  const school = currentSchool?._id;
  const season = currentSeason?._id;
  useEffect(() => {
    let live = true;
    DriveAPI.RSpaces({ school, season })
      .then(({ me, boards }) => live && setSpaces([...(me ? [me] : []), ...boards]))
      .catch((err) => {
        if (!live) return;
        setSpaces([]);
        ALERT_ERROR(err);
      });
    return () => {
      live = false;
    };
  }, [school, season]);
  return { spaces, scope: { school, season } };
};

export default useDriveSpaces;

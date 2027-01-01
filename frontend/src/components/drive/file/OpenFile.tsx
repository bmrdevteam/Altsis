/**
 * 주소가 가리키는 파일을 화면 가득 연다. 편집기는 무거워, 파일을 열 때 비로소 받는다.
 * 막 만든 빈 파일에 아무것도 하지 않고 나가면 휴지통에 넣고 알린다. 닫기 단추로 나가든 뒤로 가기로 나가든 주소를 보고 안다.
 */
import { lazy, Suspense, useEffect, useRef } from "react";
import i18n from "i18n";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import { failureText, TDrivePlace } from "../driveView";
import useDriveNotice from "../useDriveNotice";
import { LoadingFrame } from "./FileFrame";
import { touch } from "./untouched";

const DriveFile = lazy(() => import("./DriveFile"));

type Props = {
  place: TDrivePlace;
  go: (place: Partial<TDrivePlace>, options?: { replace?: boolean }) => void;
  onChanged: () => void;
  hasMine: boolean;
};

const OpenFile = ({ place, go, onChanged, hasMine }: Props) => {
  const { notify, noticeLayer } = useDriveNotice();

  const restore = async (id: string) => {
    try {
      const failure = failureText(await DriveAPI.URestore([id]));
      if (failure) alert(failure);
      onChanged();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };
  const putAway = async (id: string) => {
    try {
      const [{ ok }] = await DriveAPI.UTrash([id]);
      if (!ok) return;
      notify({ text: i18n.t("boards:drive.trashedOne", { n: 1 }), undo: () => restore(id) });
      onChanged();
    } catch (err) {
      // 부탁받은 일이 아니라 치우는 일이다. 못 하면 빈 파일이 남을 뿐이라 묻거나 막지 않는다.
      console.warn("DRIVE_PUT_AWAY", err);
    }
  };

  const before = useRef("");
  useEffect(() => {
    const left = before.current;
    before.current = place.open;
    if (left && left !== place.open && touch(left)) putAway(left);
    // 보는 화면이나 버전 기록으로 가면 공유하거나 옮길 수 있으니 남긴다.
    if (place.open && place.as !== "edit") touch(place.open);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 연 파일이 바뀔 때만
  }, [place.open, place.as]);

  return (
    <>
      {place.open && (
        <Suspense fallback={<LoadingFrame onBack={() => go({ ...place, open: "", as: "" })} />}>
          <DriveFile
            key={place.open}
            id={place.open}
            as={place.as}
            // 보기·편집·버전을 오갈 때는 방문 기록을 쌓지 않는다. 뒤로 가기는 늘 목록이다.
            onGo={(open, as) => go({ ...place, open, as }, { replace: Boolean(open) })}
            onChanged={onChanged}
            hasMine={hasMine}
          />
        </Suspense>
      )}
      {noticeLayer}
    </>
  );
};

export default OpenFile;

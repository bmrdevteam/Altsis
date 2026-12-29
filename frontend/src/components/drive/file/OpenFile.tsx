/** 주소가 가리키는 파일을 화면 가득 연다. 편집기는 무거워, 파일을 열 때 비로소 받는다. */
import { lazy, Suspense } from "react";
import Loading from "components/loading/Loading";
import { TDrivePlace } from "../driveView";

const DriveFile = lazy(() => import("./DriveFile"));

type Props = {
  place: TDrivePlace;
  go: (place: Partial<TDrivePlace>, options?: { replace?: boolean }) => void;
  onChanged: () => void;
  hasMine: boolean;
};

const OpenFile = ({ place, go, onChanged, hasMine }: Props) => {
  if (!place.open) return null;
  return (
    <Suspense fallback={<Loading />}>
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
  );
};

export default OpenFile;

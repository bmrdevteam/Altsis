/**
 * 단추 하나로 사진을 고르는 일(홈페이지·발표의 도구 줄). 자료 드라이브를 켠 학원이면 이 기기와 자료 가운데 어디서 고를지 먼저 묻고,
 * 아니면 바로 이 기기의 파일 창을 연다. layer는 그 화면에 함께 그린다.
 */
import { ChangeEvent, lazy, ReactNode, useRef, useState } from "react";
import { isPictureName } from "./attachFiles";
import DriveLayer from "./DriveLayer";
import useDriveAttach from "./useDriveAttach";

const PictureSource = lazy(() => import("./PictureSource"));

const usePickPicture = (onPicture: (picture: File) => void): { pick: () => void; layer: ReactNode } => {
  const input = useRef<HTMLInputElement>(null);
  const [asking, setAsking] = useState(false);
  const drive = useDriveAttach({ max: 1, accepts: isPictureName, onFiles: ([picture]) => onPicture(picture) });
  const fromDevice = () => input.current?.click();
  const chosen = (event: ChangeEvent<HTMLInputElement>) => {
    const picture = event.target.files?.[0];
    event.target.value = "";
    if (picture) onPicture(picture);
  };
  return {
    pick: drive.open ? () => setAsking(true) : fromDevice,
    layer: (
      <>
        <input ref={input} type="file" accept="image/*" hidden onChange={chosen} />
        {asking && drive.open && (
          <DriveLayer>
            <PictureSource onDevice={fromDevice} onDrive={drive.open} onClose={() => setAsking(false)} />
          </DriveLayer>
        )}
        {drive.layer}
      </>
    ),
  };
};

export default usePickPicture;

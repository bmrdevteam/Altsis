import { RefObject, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { FACE } from "./paintShow";
import type { TRecording } from "./useRecording";
import style from "./record.module.scss";

const share = (value: number) => `${value * 100}%`;
const SIDE = share(FACE.side);

/** 쪽 위의 동그란 얼굴. 누르면 다른 쪽 구석으로 간다 */
const RecordFace = ({ recording: { camera, left, moveFace, face } }: { recording: TRecording }) => {
  const { t } = useTranslation("editor");
  useEffect(() => {
    if (face.current) face.current.srcObject = camera;
  }, [camera, face]);
  if (!camera) return null;
  return (
    <div className={style.over}>
      <button
        type="button"
        className={style.face}
        style={{ width: share(FACE.size), bottom: share(FACE.bottom), ...(left ? { left: SIDE } : { right: SIDE }) }}
        aria-label={t("slides.record.moveFace")}
        title={t("slides.record.moveFace")}
        onClick={(event) => {
          event.stopPropagation();
          moveFace();
        }}
      >
        <video ref={face as RefObject<HTMLVideoElement>} autoPlay muted playsInline />
      </button>
    </div>
  );
};

export default RecordFace;

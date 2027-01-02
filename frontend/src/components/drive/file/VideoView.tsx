/** 드라이브의 영상. 받는 주소는 잠깐만 쓸 수 있어, 그 뒤에 멈추면 새 주소로 보던 자리부터 잇는다. */
import { useCallback, useEffect, useRef, useState } from "react";
import i18n from "i18n";
import VideoPlayer from "components/videoPlayer/VideoPlayer";
import { DriveAPI } from "hooks/useDriveAPI";
import driveStyle from "../drive.module.scss";
import style from "./driveFile.module.scss";

/** 새 주소로도 바로 멈추면 주소 탓이 아니다 */
const SOON_MS = 30 * 1000;

const VideoView = ({ id, version }: { id: string; version?: string }) => {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const since = useRef(0);
  /** 새 주소로 이을 자리 */
  const [from, setFrom] = useState({ at: 0, playing: false });

  const load = useCallback(() => {
    setFailed(false);
    return DriveAPI.RSignedUrl(id, true, version).then(
      (next) => {
        since.current = Date.now();
        setUrl(next);
      },
      (error) => {
        console.warn("DRIVE_VIDEO", error);
        setFailed(true);
      },
    );
  }, [id, version]);
  useEffect(() => void load(), [load]);

  if (failed) {
    return (
      <div className={style.center} role="alert">
        {i18n.t("boards:drive.loadFailed")}
        <button type="button" className={driveStyle.button} onClick={() => void load()}>
          {i18n.t("boards:drive.retryLoad")}
        </button>
      </div>
    );
  }
  if (!url) {
    return (
      <p className={style.center} role="status">
        {i18n.t("editor:mode.opening")}
      </p>
    );
  }
  return (
    <VideoPlayer
      className={style.video}
      src={url}
      from={from.at}
      onError={({ currentTarget }) => {
        if (Date.now() - since.current < SOON_MS) {
          setFailed(true);
          return;
        }
        setFrom({ at: currentTarget.currentTime, playing: !currentTarget.paused });
        void load();
      }}
      onLoadedMetadata={({ currentTarget }) => {
        if (from.playing) currentTarget.play().catch((error) => console.warn("DRIVE_VIDEO", error));
      }}
    />
  );
};

export default VideoView;

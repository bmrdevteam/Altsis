/** 업로드 줄을 읽는다. onDone은 한 파일이 끝날 때마다 그 파일을 넣은 곳과 함께 불린다. */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { TDriveTarget } from "types/drive";
import { uploadQueue } from "./uploadQueue";

const useUploads = (onDone?: (to: TDriveTarget) => void) => {
  const uploads = useSyncExternalStore(uploadQueue.subscribe, uploadQueue.read);
  const seen = useRef(new Set(uploads.filter(({ state }) => state === "done").map(({ id }) => id)));
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => {
    uploads.forEach(({ id, state, to }) => {
      if (state !== "done" || seen.current.has(id)) return;
      seen.current.add(id);
      onDoneRef.current?.(to);
    });
  }, [uploads]);
  return uploads;
};

export default useUploads;

/** 목록을 다시 읽을 때를 세는 수. 자료를 다루거나, 업로드가 끝나거나, Alter가 드라이브를 바꾸면(manage_drive) 오른다. */
import { useCallback, useEffect, useRef, useState } from "react";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import useUploads from "./useUploads";

const AFTER_UPLOAD_MS = 400;

const useDriveChanges = () => {
  const [version, setVersion] = useState(0);
  const timer = useRef<number>();
  const changed = useCallback(() => setVersion((current) => current + 1), []);
  // 여러 파일이 잇달아 끝나면 한 번만 다시 읽는다.
  useUploads(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(changed, AFTER_UPLOAD_MS);
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => onAlterRefresh("drive", changed), [changed]);
  return { version, changed };
};

export default useDriveChanges;

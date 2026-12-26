/** 파일의 한 버전을 받아 읽는다. version이 바뀌면 다시 받는다. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { DriveAPI } from "hooks/useDriveAPI";
import type { TFileMode } from "../driveKinds";
import { readContent, TContent } from "./fileContent";

export type TFileContent =
  | { status: "loading" }
  | { status: "ready"; version: string; bytes: ArrayBuffer; content: TContent }
  | { status: "failed"; reason: "download" | "format" };

const useFileContent = (id: string, mode: TFileMode | null, version: string) => {
  const [state, setState] = useState<TFileContent>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!mode) return undefined;
    let live = true;
    setState({ status: "loading" });
    const read = async () => {
      let reason: "download" | "format" = "download";
      try {
        const bytes = await DriveAPI.RContent(id, version);
        reason = "format";
        const content = await readContent(mode, bytes);
        if (live) setState({ status: "ready", version, bytes, content });
      } catch (error) {
        console.error(error);
        if (live) setState({ status: "failed", reason });
      }
    };
    read();
    return () => {
      live = false;
    };
  }, [id, mode, version, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return useMemo(() => ({ ...state, retry }), [state, retry]);
};

export default useFileContent;

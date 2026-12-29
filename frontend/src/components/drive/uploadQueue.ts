/**
 * 업로드 줄. 화면을 옮겨 다녀도 이어지도록 컴포넌트 밖에 하나만 둔다(useSyncExternalStore로 읽는다).
 * 동시에 3개씩 보내고, 하나가 실패해도 나머지는 계속한다.
 */
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveTarget } from "types/drive";
import { FILE_LIMIT_BYTES } from "./driveView";
import { sendImageThumb } from "./file/imageThumb";

/** version이면 그 id의 파일에 새 버전으로 올린다. */
export type TUploadWay = { kind: "new"; keepBoth: boolean } | { kind: "version"; id: string };
export type TUpload = {
  id: number;
  file: File;
  to: TDriveTarget;
  way: TUploadWay;
  state: "waiting" | "sending" | "done" | "failed";
  sent: number;
  /** 실패한 까닭(오류 코드) */
  error?: string;
};

const AT_ONCE = 3;
let uploads: TUpload[] = [];
let lastId = 0;
const listeners = new Set<() => void>();
const aborts = new Map<number, AbortController>();

const set = (next: TUpload[]) => {
  uploads = next;
  listeners.forEach((listener) => listener());
};
const patch = (id: number, change: Partial<TUpload>) =>
  set(uploads.map((upload) => (upload.id === id ? { ...upload, ...change } : upload)));

const codeOf = (err: unknown): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "DRIVE_UPLOAD_LOST";

const send = async ({ id, file, to, way }: TUpload) => {
  const abort = new AbortController();
  aborts.set(id, abort);
  patch(id, { state: "sending", sent: 0, error: undefined });
  const options = { signal: abort.signal, onSent: (sent: number) => patch(id, { sent }) };
  try {
    const { item } =
      way.kind === "version" ? await DriveAPI.CVersion(way.id, file, options) : await DriveAPI.CFile(to, file, { keepBoth: way.keepBoth, ...options });
    await sendImageThumb(item, file);
    patch(id, { state: "done", sent: file.size });
  } catch (err) {
    // 취소한 것은 이미 줄에서 빠져 있어 아무것도 바뀌지 않는다.
    patch(id, { state: "failed", error: codeOf(err) });
  } finally {
    aborts.delete(id);
    next();
  }
};

const next = () => {
  const free = AT_ONCE - aborts.size;
  uploads.filter((upload) => upload.state === "waiting").slice(0, Math.max(0, free)).forEach(send);
};

export const uploadQueue = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  read: () => uploads,
  add: (files: { file: File; to: TDriveTarget; way: TUploadWay }[]) => {
    set([
      ...uploads,
      ...files.map(({ file, to, way }): TUpload => {
        const tooBig = file.size > FILE_LIMIT_BYTES;
        lastId += 1;
        return { id: lastId, file, to, way, state: tooBig ? "failed" : "waiting", sent: 0, error: tooBig ? "DRIVE_FILE_TOO_BIG" : undefined };
      }),
    ]);
    next();
  },
  cancel: (id: number) => {
    set(uploads.filter((upload) => upload.id !== id));
    aborts.get(id)?.abort();
  },
  retry: (id: number) => {
    patch(id, { state: "waiting" });
    next();
  },
  /** 끝난 줄을 치운다. 보내는 중인 것은 남는다. */
  clear: () => set(uploads.filter(({ state }) => state === "waiting" || state === "sending")),
};

export const isBusy = (list: TUpload[]) => list.some(({ state }) => state === "waiting" || state === "sending");

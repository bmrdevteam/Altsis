/**
 * 작은 그림이 없는 파일의 그림을 만드는 줄. 화면에 보이는 것만, 한 번에 하나씩 만든다.
 * 고칠 수 있는 사람이 만든 것은 서버에 두어 다음부터 모두 바로 본다. 볼 수만 있는 사람의 것은 이 화면에서만 쓴다.
 */
import { TDriveItem } from "types/drive";
import { isTextOnly, modeOf } from "./driveKinds";
import { isPicture, sendThumb } from "./file/imageThumb";

/** 목록을 보기만 해도 받는 파일이라 편집 한도(20MB)보다 작게 둔다 */
const MAX_BYTES = 10 * 1024 * 1024;

export const canMakeThumb = (item: TDriveItem): boolean =>
  item.kind === "file" &&
  Boolean(item.size) &&
  (item.size as number) <= MAX_BYTES &&
  (Boolean(modeOf(item)) || isTextOnly(item) || item.ext === "pdf" || isPicture(item.name));

export const thumbKey = ({ id, version }: TDriveItem) => `${id}:${version}`;

/** 만든 그림의 주소. 그리지 못한 것은 빈 글로 적어 다시 만들지 않는다. */
const made = new Map<string, string>();
const wanted = new Map<string, TDriveItem>();
const listeners = new Set<() => void>();
let busy = false;

const make = async (item: TDriveItem): Promise<string> => {
  const { drawItem } = await import("./file/thumbs");
  const canvas = await drawItem(item);
  if (!canvas) return "";
  if (item.can.edit) sendThumb(item, canvas).catch((error) => console.warn("DRIVE_THUMB", error));
  return canvas.toDataURL("image/jpeg", 0.85);
};

const next = async () => {
  if (busy) return;
  const [entry] = Array.from(wanted);
  if (!entry) return;
  const [key, item] = entry;
  busy = true;
  wanted.delete(key);
  try {
    made.set(key, await make(item));
  } catch (error) {
    made.set(key, "");
    console.warn("DRIVE_THUMB", error);
  } finally {
    busy = false;
  }
  listeners.forEach((listener) => listener());
  next();
};

export const thumbMaker = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  read: (item: TDriveItem): string => made.get(thumbKey(item)) ?? "",
  want: (item: TDriveItem) => {
    const key = thumbKey(item);
    if (made.has(key) || !canMakeThumb(item)) return;
    wanted.set(key, item);
    next();
  },
  /** 화면에서 벗어났다. 이미 만들고 있는 것은 마친다. */
  drop: (item: TDriveItem) => {
    wanted.delete(thumbKey(item));
  },
};

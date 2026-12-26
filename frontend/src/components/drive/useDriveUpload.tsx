/**
 * 파일이나 폴더를 골라 업로드 줄에 넣기까지: 한도 → 폴더 만들기 → 같은 이름 확인 → 묻기 → 줄에 넣기.
 * 고르기 칸과 묻는 창은 dialog에 담아 돌려준다.
 */
import { useRef, useState } from "react";
import i18n from "i18n";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveTarget } from "types/drive";
import { droppedFiles, folderFiles, TPicked } from "./droppedFiles";
import { FILES_AT_ONCE, FOLDER_FILES_AT_ONCE } from "./driveView";
import SameNameDialog, { TAnswered, TAsked } from "./SameNameDialog";
import { uploadQueue } from "./uploadQueue";

const nameKeyOf = (name: string) => name.normalize("NFC").trim().toLowerCase();

/** 같은 폴더에 넣을 것끼리 묶는다. 길이 짧은 폴더가 먼저 온다. */
const byFolder = (picked: TPicked[]): { path: string[]; files: File[] }[] => {
  const groups = new Map<string, { path: string[]; files: File[] }>();
  picked.forEach(({ file, path }) => {
    const key = path.join("/");
    groups.set(key, { path, files: [...(groups.get(key)?.files ?? []), file] });
  });
  return Array.from(groups.values()).sort((a, b) => a.path.length - b.path.length);
};

/** 길에 있는 폴더를 찾거나 만든다. 한 번 찾은 폴더는 다시 찾지 않는다. */
const folderMaker = (top: TDriveTarget) => {
  const made = new Map<string, Promise<string>>();
  const idOf = (path: string[]): Promise<string | null> => {
    if (!path.length) return Promise.resolve(top.parent);
    const key = path.join("/");
    const known = made.get(key);
    if (known) return known;
    const id = idOf(path.slice(0, -1))
      .then((parent) => DriveAPI.CFolder({ space: top.space, parent }, path[path.length - 1], true))
      .then((folder) => folder.id);
    made.set(key, id);
    return id;
  };
  return idOf;
};

const chunksOf = <T,>(list: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** 넣을 곳에 이미 있는 이름을 가려낸다. */
const sortOut = async (to: TDriveTarget, files: File[]): Promise<{ asked: TAsked[]; rest: TAnswered[] }> => {
  const answers = await Promise.all(chunksOf(files, FILES_AT_ONCE).map((some) => DriveAPI.CSameNames(to, some.map(({ name }) => name))));
  const byName = new Map(answers.flat().map((same) => [nameKeyOf(same.name), same]));
  const sameOf = (file: File) => byName.get(nameKeyOf(file.name));
  return {
    asked: files.flatMap((file) => {
      const same = sameOf(file);
      return same ? [{ file, to, same }] : [];
    }),
    rest: files.filter((file) => !sameOf(file)).map((file) => ({ file, to, way: { kind: "new", keepBoth: true } })),
  };
};

const useDriveUpload = (to: TDriveTarget, onFolders: () => void) => {
  const input = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [asking, setAsking] = useState<{ asked: TAsked[]; rest: TAnswered[] } | null>(null);

  const add = async (picked: TPicked[]) => {
    if (!picked.length) return;
    const hasFolder = picked.some(({ path }) => path.length > 0);
    const max = hasFolder ? FOLDER_FILES_AT_ONCE : FILES_AT_ONCE;
    // 폴더는 일부만 올라가면 무엇이 빠졌는지 알기 어려워 아예 하지 않는다.
    if (picked.length > max) alert(i18n.t(hasFolder ? "boards:drive.tooManyInFolder" : "boards:drive.tooMany", { max }));
    if (picked.length > max && hasFolder) return;
    const idOf = folderMaker(to);
    const asked: TAsked[] = [];
    const rest: TAnswered[] = [];
    try {
      for (const { path, files } of byFolder(picked.slice(0, max))) {
        const sorted = await sortOut({ space: to.space, parent: await idOf(path) }, files);
        asked.push(...sorted.asked);
        rest.push(...sorted.rest);
      }
      if (asked.length) setAsking({ asked, rest });
      else uploadQueue.add(rest);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      if (hasFolder) onFolders();
    }
  };

  const drop = (data: DataTransfer) => {
    droppedFiles(data, FOLDER_FILES_AT_ONCE).then(add).catch(ALERT_ERROR);
  };

  const dialog = (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        data-testid="drive-file-input"
        onChange={(event) => {
          add(Array.from(event.target.files ?? []).map((file) => ({ file, path: [] })));
          event.target.value = "";
        }}
      />
      <input
        ref={folderInput}
        type="file"
        hidden
        data-testid="drive-folder-input"
        // React가 모르는 속성이라 형을 풀어 넣는다
        {...{ webkitdirectory: "" }}
        onChange={(event) => {
          add(folderFiles(Array.from(event.target.files ?? [])));
          event.target.value = "";
        }}
      />
      {asking && (
        <SameNameDialog
          asked={asking.asked}
          onClose={() => setAsking(null)}
          onDone={(answered) => {
            setAsking(null);
            uploadQueue.add([...asking.rest, ...answered]);
          }}
        />
      )}
    </>
  );
  return { pick: () => input.current?.click(), pickFolder: () => folderInput.current?.click(), drop, dialog };
};

export default useDriveUpload;

/**
 * 파일을 골라 업로드 줄에 넣기까지: 폴더 거르기 → 100개 한도 → 같은 이름 확인 → 묻기 → 줄에 넣기.
 * 파일 고르기 칸과 묻는 창은 dialog에 담아 돌려준다.
 */
import { useRef, useState } from "react";
import i18n from "i18n";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveTarget } from "types/drive";
import { FILES_AT_ONCE } from "./driveView";
import SameNameDialog, { TAnswered, TAsked } from "./SameNameDialog";
import { uploadQueue } from "./uploadQueue";

/** 끌어다 놓은 것 가운데 파일만. 폴더는 File처럼 보이지만 읽을 수 없어 따로 알아낸다. */
export const droppedFiles = (data: DataTransfer): { files: File[]; folders: number } => {
  const items = Array.from(data.items ?? []).filter(({ kind }) => kind === "file");
  if (!items.length) return { files: Array.from(data.files), folders: 0 };
  const isFolder = (item: DataTransferItem) => Boolean(item.webkitGetAsEntry?.()?.isDirectory);
  const files = items.filter((item) => !isFolder(item)).map((item) => item.getAsFile());
  return { files: files.filter((file): file is File => Boolean(file)), folders: items.filter(isFolder).length };
};

const nameKeyOf = (name: string) => name.normalize("NFC").trim().toLowerCase();

const useDriveUpload = (to: TDriveTarget) => {
  const input = useRef<HTMLInputElement>(null);
  const [asking, setAsking] = useState<{ asked: TAsked[]; rest: TAnswered[]; to: TDriveTarget } | null>(null);

  const add = async (picked: File[]) => {
    if (!picked.length) return;
    if (picked.length > FILES_AT_ONCE) alert(i18n.t("boards:drive.tooMany"));
    const files = picked.slice(0, FILES_AT_ONCE);
    try {
      const same = await DriveAPI.CSameNames(to, files.map(({ name }) => name));
      const byName = new Map(same.map((one) => [nameKeyOf(one.name), one]));
      const sameOf = (file: File) => byName.get(nameKeyOf(file.name));
      const rest = files
        .filter((file) => !sameOf(file))
        .map((file): TAnswered => ({ file, way: { kind: "new", keepBoth: true } }));
      const asked = files.flatMap((file) => {
        const found = sameOf(file);
        return found ? [{ file, same: found }] : [];
      });
      if (asked.length) setAsking({ asked, rest, to });
      else uploadQueue.add(to, rest);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const drop = (data: DataTransfer) => {
    const { files, folders } = droppedFiles(data);
    if (folders) alert(i18n.t("boards:drive.dropFolder"));
    add(files);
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
          add(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      {asking && (
        <SameNameDialog
          asked={asking.asked}
          onClose={() => setAsking(null)}
          onDone={(answered) => {
            setAsking(null);
            uploadQueue.add(asking.to, [...asking.rest, ...answered]);
          }}
        />
      )}
    </>
  );
  return { pick: () => input.current?.click(), drop, dialog };
};

export default useDriveUpload;

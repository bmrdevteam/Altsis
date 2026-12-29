/** 메모지에 붙일 파일을 내 드라이브의 「메모」 폴더에 올린다. */
import i18n from "i18n";
import { sendImageThumb } from "components/drive/file/imageThumb";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem } from "types/drive";

const MINE = "me";

/** 하나씩 올리고, 올라간 것마다 알린다. 도중에 막히면 던지므로 부른 쪽은 올라간 것까지 알고 있다. */
export const uploadNoteFiles = async (files: File[], onSent: (item: TDriveItem, file: File) => void): Promise<void> => {
  if (!files.length) return;
  const folder = await DriveAPI.CFolder({ space: MINE, parent: null }, i18n.t("common:note.folder"), true);
  for (const file of files) {
    const { item } = await DriveAPI.CFile({ space: MINE, parent: folder.id }, file, { keepBoth: true });
    onSent(item, file);
    await sendImageThumb(item, file);
  }
};

/** 올렸지만 메모지에 붙지 않은 것을 치운다. 실패해도 드라이브에 보이게 남을 뿐이다. */
export const dropNoteFiles = (ids: string[]): void => {
  if (ids.length) DriveAPI.UTrash(ids).catch((error) => console.warn("NOTE_FILE", error));
};

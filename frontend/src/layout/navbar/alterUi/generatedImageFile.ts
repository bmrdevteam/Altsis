import axios from "axios";
import i18n from "i18n";
import { MY_SPACE } from "components/drive/driveView";
import { DriveAPI } from "hooks/useDriveAPI";
import type { TDriveItem } from "types/drive";

/** 내려받을 파일 이름. 파일 이름에 쓸 수 없는 문자는 뺀다. */
export const imageFileName = (alt: string, url: string) => {
  const ext = (/\.(png|jpe?g|webp|gif)(\?|$)/i.exec(url)?.[1] || "png").toLowerCase();
  const base = String(alt || i18n.t("alter:image.generated"))
    .replace(/[\\/:*?"<>|#&'%]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return `${base || i18n.t("alter:image.generated")}.${ext}`;
};

export type TGeneratedImage = { url: string; alt: string; /** 파일 저장소의 이름. 이 이름으로 서버에서 파일을 받는다. */ fileKey?: string };

/** 만든 그림의 파일. 파일 저장소는 주소가 달라 바로 읽지 못하므로 서버를 거친다. 받지 못하면 던진다. */
export const imageFile = async ({ url, alt, fileKey }: TGeneratedImage): Promise<File> => {
  const { data } = await axios.get<Blob>(fileKey ? `${process.env.REACT_APP_SERVER_URL}/api/ai/alter/image` : url, {
    responseType: "blob",
    ...(fileKey ? { params: { key: fileKey }, withCredentials: true } : {}),
  });
  return new File([data], imageFileName(alt, fileKey || url), { type: data.type || "image/png" });
};

/** 내 드라이브의 「Alter 그림」 폴더에 둔다. 폴더가 없으면 만든다. */
export const saveImageToDrive = async (image: TGeneratedImage): Promise<TDriveItem> => {
  const file = await imageFile(image);
  const folder = await DriveAPI.CFolder({ space: MY_SPACE, parent: null }, i18n.t("alter:image.folder"), true);
  return (await DriveAPI.CFile({ space: MY_SPACE, parent: folder.id }, file, { keepBoth: true })).item;
};

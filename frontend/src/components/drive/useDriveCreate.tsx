/** 「새로 만들기」: 지금 폴더에 폴더를 만들거나 파일을 업로드한다. */
import { useState } from "react";
import i18n from "i18n";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveTarget } from "types/drive";
import { TMenuEntry } from "./DriveMenu";
import NameDialog from "./NameDialog";
import useDriveUpload from "./useDriveUpload";

export type TDriveCreate = {
  /** 메뉴의 줄. 쓸 수 없는 자리면 빈 배열 */
  entries: TMenuEntry[];
  upload: () => void;
  drop: (data: DataTransfer) => void;
};

const useDriveCreate = (to: TDriveTarget, canWrite: boolean, onMade: (to: TDriveTarget) => void) => {
  const upload = useDriveUpload(to);
  const [naming, setNaming] = useState(false);
  const create: TDriveCreate = {
    entries: canWrite
      ? [
          { key: "folder", icon: "folder", label: i18n.t("boards:drive.folder"), run: () => setNaming(true) },
          { key: "upload", icon: "upload", label: i18n.t("boards:drive.uploadFiles"), run: upload.pick },
        ]
      : [],
    upload: upload.pick,
    drop: upload.drop,
  };
  const layer = (
    <>
      {upload.dialog}
      {naming && (
        <NameDialog
          title={i18n.t("boards:drive.name.folder")}
          go={i18n.t("boards:drive.name.make")}
          initial={i18n.t("boards:drive.newFolder")}
          onClose={() => setNaming(false)}
          onSubmit={async (name) => {
            await DriveAPI.CFolder(to, name);
            onMade(to);
          }}
        />
      )}
    </>
  );
  return { create, layer };
};

export default useDriveCreate;

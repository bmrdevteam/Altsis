/** 보드 안의 「자료」 탭: 그 보드의 공용 자료. */
import DriveFolder from "./DriveFolder";
import UploadTray from "./UploadTray";
import OpenFile from "./file/OpenFile";
import useDriveChanges from "./useDriveChanges";
import useDriveCreate from "./useDriveCreate";
import useDrivePlace from "./useDrivePlace";
import useDriveSpaces from "./useDriveSpaces";
import { itemPath, MY_SPACE } from "./driveView";
import { useAppNavigate } from "hooks/useAppNavigate";
import style from "./drive.module.scss";

const BoardDrive = ({ boardId }: { boardId: string }) => {
  const navigate = useAppNavigate();
  const { place, go } = useDrivePlace();
  const { spaces, scope } = useDriveSpaces(boardId);
  const { version, changed } = useDriveChanges();
  const here = spaces?.find(({ id }) => id === boardId);
  const { create, layer } = useDriveCreate({ space: boardId, parent: place.folder || null }, Boolean(here?.canWrite), (to, file) => {
    changed();
    if (file) go({ folder: to.parent ?? "", open: file.id, as: "edit" });
  });

  return (
    <div className={style.boardTab}>
      <DriveFolder
        inBoard
        space={boardId}
        folder={place.folder}
        info={place.item}
        // 이 탭은 늘 이 보드라 자리는 주소에 적지 않는다.
        go={({ drive, ...next }, options) =>
          drive && drive !== boardId && next.item ? navigate(itemPath(next.item)) : go(next, options)
        }
        spaces={spaces ?? []}
        scope={scope}
        create={create}
        version={version}
        changed={changed}
      />
      <UploadTray hidden={Boolean(place.open)} />
      <OpenFile place={place} go={go} onChanged={changed} hasMine={Boolean(spaces?.some(({ id }) => id === MY_SPACE))} />
      {layer}
    </div>
  );
};

export default BoardDrive;

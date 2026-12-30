/**
 * 「새로 만들기」: 지금 폴더에 폴더·문서·시트·발표·홈페이지를 만들거나 파일과 폴더를 업로드한다.
 * 파일은 이름을 묻지 않고 바로 연다. 이름은 고치는 화면의 제목 칸에서 바꾼다. 폴더는 열어서 고칠 곳이 없어 이름부터 묻는다.
 */
import { lazy, Suspense, useState } from "react";
import { createPortal } from "react-dom";
import i18n from "i18n";
import Loading from "components/loading/Loading";
import SampleDialog from "components/samples/SampleDialog";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import type { TDocStart } from "pages/boards/postMode/docStart";
import { TDriveItem, TDriveTarget } from "types/drive";
import { TMenuEntry } from "./DriveMenu";
import { NEW_FILES, TNewFile } from "./driveKinds";
import { blankFile, fileOfStart } from "./file/fileContent";
import { markUntouched } from "./file/untouched";
import NameDialog from "./NameDialog";
import style from "./drive.module.scss";
import useDriveUpload from "./useDriveUpload";

const TemplateNew = lazy(() => import("./TemplateNew"));
/** 만들어 둔 것에서 고르는 창 */
type TPicking = "sample" | "template";

export type TDriveCreate = {
  /** 메뉴의 줄. 쓸 수 없는 자리면 빈 배열 */
  entries: TMenuEntry[];
  upload: () => void;
  drop: (data: DataTransfer) => void;
};

/** @param onMade file은 새로 만든 문서다. 바로 고치는 화면으로 연다 */
const useDriveCreate = (to: TDriveTarget, canWrite: boolean, onMade: (to: TDriveTarget, file?: TDriveItem) => void) => {
  const upload = useDriveUpload(to, () => onMade(to));
  const [picking, setPicking] = useState<TPicking | null>(null);
  const [naming, setNaming] = useState(false);
  const [making, setMaking] = useState(false);
  const makeFile = async (kind: TNewFile) => {
    setMaking(true);
    try {
      // 같은 이름이 있으면 서버가 「(2)」를 붙인다.
      const { item } = await DriveAPI.CFile(to, await blankFile(kind, i18n.t(`editor:mode.new.${kind.mode}`)), { keepBoth: true });
      markUntouched(item.id);
      onMade(to, item);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setMaking(false);
    }
  };
  const create: TDriveCreate = {
    entries: canWrite
      ? [
          { key: "folder", icon: "folder", label: i18n.t("boards:drive.folder"), run: () => setNaming(true) },
          ...NEW_FILES.map((kind, i) => ({
            key: kind.mode,
            icon: kind.icon,
            label: i18n.t(`editor:mode.${kind.mode}`),
            run: () => makeFile(kind),
            starts: i === 0,
          })),
          { key: "sample", icon: "dashboard", label: i18n.t("boards:docs.sample"), run: () => setPicking("sample") },
          { key: "template", icon: "article", label: i18n.t("common:template.title"), run: () => setPicking("template") },
          { key: "upload", icon: "upload", label: i18n.t("boards:drive.uploadFiles"), run: upload.pick, starts: true },
          { key: "uploadFolder", icon: "folder", label: i18n.t("boards:drive.uploadFolder"), run: upload.pickFolder },
        ]
      : [],
    upload: upload.pick,
    drop: upload.drop,
  };

  const makeFolder = async (name: string) => {
    await DriveAPI.CFolder(to, name);
    onMade(to);
  };
  const picked = (item: TDriveItem) => {
    setPicking(null);
    onMade(to, item);
  };
  const startSample = async (start: TDocStart) => {
    const { item } = await DriveAPI.CFile(to, await fileOfStart(start), { keepBoth: true });
    picked(item);
  };
  const newFolder = i18n.t("boards:drive.name.folder");

  const layer = (
    <>
      {upload.dialog}
      <SampleDialog open={picking === "sample"} onStart={startSample} onClose={() => setPicking(null)} />
      {picking === "template" && (
        <Suspense fallback={null}>
          <TemplateNew to={to} onClose={() => setPicking(null)} onMade={picked} />
        </Suspense>
      )}
      {naming && <NameDialog title={newFolder} go={i18n.t("boards:drive.name.make")} initial={newFolder} onClose={() => setNaming(false)} onSubmit={makeFolder} />}
      {making && createPortal(<div className={style.making}><Loading height="100%" /></div>, document.body)}
    </>
  );
  return { create, layer };
};

export default useDriveCreate;

/** 「새로 만들기」: 지금 폴더에 폴더·문서·시트·발표·홈페이지를 만들거나 파일과 폴더를 업로드한다. */
import { lazy, Suspense, useState } from "react";
import i18n from "i18n";
import SampleDialog from "components/samples/SampleDialog";
import { DriveAPI } from "hooks/useDriveAPI";
import type { TDocStart } from "pages/boards/postMode/docStart";
import { TDriveItem, TDriveTarget } from "types/drive";
import { TMenuEntry } from "./DriveMenu";
import { NEW_FILES, TNewFile } from "./driveKinds";
import { blankFile, fileOfStart } from "./file/fileContent";
import NameDialog from "./NameDialog";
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
  const [naming, setNaming] = useState<"folder" | TNewFile | null>(null);
  const create: TDriveCreate = {
    entries: canWrite
      ? [
          { key: "folder", icon: "folder", label: i18n.t("boards:drive.folder"), run: () => setNaming("folder") },
          ...NEW_FILES.map((kind, i) => ({
            key: kind.mode,
            icon: kind.icon,
            label: i18n.t(`editor:mode.${kind.mode}`),
            run: () => setNaming(kind),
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

  const make = async (name: string) => {
    if (naming === "folder") {
      await DriveAPI.CFolder(to, name);
      onMade(to);
      return;
    }
    if (!naming) return;
    const { item } = await DriveAPI.CFile(to, await blankFile(naming, name), { keepBoth: true });
    onMade(to, item);
  };
  const picked = (item: TDriveItem) => {
    setPicking(null);
    onMade(to, item);
  };
  const startSample = async (start: TDocStart) => {
    const { item } = await DriveAPI.CFile(to, await fileOfStart(start), { keepBoth: true });
    picked(item);
  };
  const title = naming === "folder" ? i18n.t("boards:drive.name.folder") : naming ? i18n.t(`editor:mode.new.${naming.mode}`) : "";

  const layer = (
    <>
      {upload.dialog}
      <SampleDialog open={picking === "sample"} onStart={startSample} onClose={() => setPicking(null)} />
      {picking === "template" && (
        <Suspense fallback={null}>
          <TemplateNew to={to} onClose={() => setPicking(null)} onMade={picked} />
        </Suspense>
      )}
      {naming && <NameDialog title={title} go={i18n.t("boards:drive.name.make")} initial={title} onClose={() => setNaming(null)} onSubmit={make} />}
    </>
  );
  return { create, layer };
};

export default useDriveCreate;

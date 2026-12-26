/** 자료 하나의 정보. 넓은 화면은 목록 오른쪽 칸, 휴대폰은 아래 판. */
import { useEffect, useState } from "react";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import Svg from "assets/svg/Svg";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem, TDriveItemDetail, TDriveSpace, TDriveSpaceDetail, TDriveStep } from "types/drive";
import DriveIcon from "./DriveIcon";
import { amountText, sizeText, spaceName, whenText } from "./driveView";
import style from "./drive.module.scss";

type Props = {
  id: string;
  /** 바뀌면 다시 읽는다 */
  version: number;
  detail: TDriveSpaceDetail | null;
  onOpen: (item: TDriveItem) => void;
  onDownload: (item: TDriveItem) => void;
  onClose: () => void;
};
type TInfo = { space: TDriveSpace; path: TDriveStep[]; item: TDriveItemDetail };

const DriveInfo = ({ id, version, detail, onOpen, onDownload, onClose }: Props) => {
  const [info, setInfo] = useState<TInfo | null>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    let live = true;
    DriveAPI.RItem(id)
      .then((next) => live && setInfo(next))
      .catch(() => live && setGone(true));
    return () => {
      live = false;
    };
  }, [id, version]);

  const rows = ({ space, path, item }: TInfo): [string, string][] => {
    const readers =
      space.type === "user"
        ? i18n.t("boards:drive.info.onlyMe")
        : detail?.readers != null && detail.id === space.id
          ? i18n.t(`boards:${countKey("drive.readers", detail.readers)}`, { n: detail.readers })
          : "";
    const isFile = item.kind === "file";
    return [
      [i18n.t("boards:drive.info.place"), [spaceName(space), ...path.map(({ name }) => name)].join(" › ")],
      [i18n.t("boards:drive.info.by"), item.createdByName],
      [i18n.t("boards:drive.info.made"), whenText(item.createdAt)],
      [i18n.t("boards:drive.info.modified"), whenText(item.modifiedAt)],
      [i18n.t("boards:drive.info.modifiedBy"), item.modifiedByName],
      [i18n.t(isFile ? "boards:drive.info.size" : "boards:drive.info.inside"), isFile || item.count != null ? amountText(item) : ""],
      [i18n.t("boards:drive.info.readers"), readers],
      [
        i18n.t("boards:drive.info.versions"),
        item.versions > 1
          ? i18n.t(`boards:${countKey("drive.info.versionSize", item.versions)}`, { n: item.versions, size: sizeText(item.totalBytes) })
          : "",
      ],
    ].filter(([, value]) => value) as [string, string][];
  };

  return (
    <aside className={style.info} aria-label={i18n.t("boards:drive.info.title")}>
      <header className={style.infoHead}>
        <strong>{i18n.t("boards:drive.info.title")}</strong>
        <button type="button" className={style.iconButton} aria-label={i18n.t("boards:drive.info.close")} onClick={onClose}>
          <Svg type="x" width="20px" height="20px" />
        </button>
      </header>
      {!info ? (
        <p className={style.note} role="status">
          {i18n.t(gone ? "boards:drive.noAccessDesc" : "boards:drive.loading")}
        </p>
      ) : (
        <>
          <div className={style.infoName}>
            <DriveIcon item={info.item} />
            <strong>{info.item.name}</strong>
          </div>
          <dl className={style.infoRows}>
            {rows(info).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className={style.infoButtons}>
            <button type="button" className={style.buttonMain} onClick={() => onOpen(info.item)}>
              {i18n.t("boards:drive.info.open")}
            </button>
            {info.item.kind === "file" && (
              <button type="button" className={style.button} onClick={() => onDownload(info.item)}>
                {i18n.t("boards:drive.menu.download")}
              </button>
            )}
          </div>
        </>
      )}
    </aside>
  );
};

export default DriveInfo;

/** 자료 하나의 정보. 넓은 화면은 목록 오른쪽 칸, 휴대폰은 아래 판. */
import { useEffect, useMemo, useState } from "react";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import Svg from "assets/svg/Svg";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem, TDriveItemDetail, TDriveSpace, TDriveSpaceDetail, TDriveStep } from "types/drive";
import DriveCover from "./DriveCover";
import DriveIcon from "./DriveIcon";
import { canEditHere } from "./driveKinds";
import { amountText, MY_SPACE, sizeText, spaceName, TOpenAs, whenText } from "./driveView";
import useDriveThumbs from "./useDriveThumbs";
import style from "./drive.module.scss";

type Props = {
  id: string;
  /** 바뀌면 다시 읽는다 */
  version: number;
  detail: TDriveSpaceDetail | null;
  onOpen: (item: TDriveItem) => void;
  onOpenAs: (item: TDriveItem, as: TOpenAs) => void;
  onDownload: (item: TDriveItem) => void;
  canShare: (item: TDriveItem) => boolean;
  onShare: (item: TDriveItem) => void;
  onChanged: () => void;
  onClose: () => void;
};
type TInfo = { space: TDriveSpace; path: TDriveStep[]; item: TDriveItemDetail };

const DriveInfo = ({ id, version, detail, onOpen, onOpenAs, onDownload, canShare, onShare, onChanged, onClose }: Props) => {
  const [info, setInfo] = useState<TInfo | null>(null);
  const [gone, setGone] = useState(false);

  const files = useMemo(() => (info ? [info.item] : undefined), [info]);
  const thumbs = useDriveThumbs(info?.item.space ?? "", info?.item.parent ?? "", files);

  useEffect(() => {
    let live = true;
    DriveAPI.RItem(id)
      .then((next) => live && setInfo(next))
      .catch(() => live && setGone(true));
    return () => {
      live = false;
    };
  }, [id, version]);

  const setCoEdit = async (on: boolean) => {
    try {
      await DriveAPI.UCoEdit(id, on);
      onChanged();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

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
          {info.item.kind === "file" && <DriveCover item={info.item} src={thumbs[info.item.id]} />}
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
          {info.item.kind === "file" && info.item.space !== MY_SPACE && (info.item.can.change || info.item.coEdit) && (
            <div className={style.coEdit}>
              <span>
                <strong>{i18n.t("boards:drive.coEdit.name")}</strong>
                <small>{i18n.t("boards:drive.coEdit.desc")}</small>
              </span>
              <ToggleSwitch
                checked={Boolean(info.item.coEdit)}
                disabled={!info.item.can.change}
                ariaLabel={i18n.t("boards:drive.coEdit.name")}
                onChange={setCoEdit}
              />
            </div>
          )}
          <div className={style.infoButtons}>
            <button type="button" className={style.buttonMain} onClick={() => onOpen(info.item)}>
              {i18n.t("boards:drive.info.open")}
            </button>
            {canEditHere(info.item) && (
              <button type="button" className={style.button} onClick={() => onOpenAs(info.item, "edit")}>
                {i18n.t("boards:drive.menu.edit")}
              </button>
            )}
            {info.item.kind === "file" && (
              <button type="button" className={style.button} onClick={() => onDownload(info.item)}>
                {i18n.t("boards:drive.menu.download")}
              </button>
            )}
            {canShare(info.item) && (
              <button type="button" className={style.button} onClick={() => onShare(info.item)}>
                {i18n.t("boards:drive.menu.share")}
              </button>
            )}
          </div>
        </>
      )}
    </aside>
  );
};

export default DriveInfo;

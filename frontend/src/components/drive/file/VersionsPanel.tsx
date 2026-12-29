/** 버전 기록. 고르면 그 버전을 보여 주고, 복원은 그 화면의 단추로 한다. */
import { useEffect, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveVersion } from "types/drive";
import { sizeText, momentText } from "../driveView";
import driveStyle from "../drive.module.scss";
import { lostOfCodes, lostText } from "./lostParts";
import style from "./driveFile.module.scss";

type Props = {
  id: string;
  /** 지금 버전. 바뀌면 다시 읽는다 */
  current: string;
  shown: string;
  onPick: (version: TDriveVersion) => void;
  onClose: () => void;
};

const howText = ({ how, original, restoredFrom }: TDriveVersion): string => {
  if (original) return i18n.t("boards:drive.versions.original");
  if (how === "restore") return i18n.t("boards:drive.versions.restore", { when: momentText(restoredFrom ?? "") });
  return how === "upload" ? i18n.t("boards:drive.versions.upload") : "";
};

const VersionsPanel = ({ id, current, shown, onPick, onClose }: Props) => {
  const [versions, setVersions] = useState<TDriveVersion[] | "failed" | null>(null);
  useEffect(() => {
    let live = true;
    DriveAPI.RVersions(id)
      .then((next) => live && setVersions(next))
      .catch(() => live && setVersions("failed"));
    return () => {
      live = false;
    };
  }, [id, current]);

  const line = (version: TDriveVersion) => {
    const lost = lostOfCodes(version.lost).map(lostText);
    return (
      <li key={version.id}>
        <button type="button" className={style.version} aria-current={version.id === shown || undefined} onClick={() => onPick(version)}>
          <span className={style.initial} aria-hidden>
            {version.byName.slice(0, 1)}
          </span>
          <span className={style.versionText}>
            <strong>{momentText(version.savedAt)}</strong>
            <span>{[version.byName, sizeText(version.size)].join(" · ")}</span>
            {version.current && <span className={style.versionNow}>{i18n.t("boards:drive.versions.current")}</span>}
            {howText(version) && <span>{howText(version)}</span>}
            {lost.length > 0 && <span className={style.versionLost}>{i18n.t("boards:drive.versions.lost", { what: lost.join(", ") })}</span>}
          </span>
        </button>
      </li>
    );
  };

  return (
    <aside className={style.panel} aria-label={i18n.t("boards:drive.versions.title")}>
      <header>
        <strong>{i18n.t("boards:drive.versions.title")}</strong>
        <button type="button" className={driveStyle.iconButton} aria-label={i18n.t("boards:drive.versions.close")} onClick={onClose}>
          <Svg type="x" width="20px" height="20px" />
        </button>
      </header>
      {Array.isArray(versions) ? (
        <ul>{versions.map(line)}</ul>
      ) : (
        <p className={driveStyle.note} role="status">
          {i18n.t(versions ? "boards:drive.loadFailed" : "boards:drive.loading")}
        </p>
      )}
      <p className={driveStyle.note}>{i18n.t("boards:drive.versions.kept")}</p>
    </aside>
  );
};

export default VersionsPanel;

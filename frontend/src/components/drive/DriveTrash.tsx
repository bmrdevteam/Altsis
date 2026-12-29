/** 휴지통: 내 자료의 것과, 보드에서 내가 버렸거나 관리하는 것. */
import { useCallback, useEffect, useState } from "react";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import Svg from "assets/svg/Svg";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI, TSchoolScope } from "hooks/useDriveAPI";
import { TDriveTrashed } from "types/drive";
import DriveEmpty from "./DriveEmpty";
import DriveIcon from "./DriveIcon";
import { daysLeft, failureText, MY_SPACE } from "./driveView";
import style from "./drive.module.scss";

/** 이 날 수부터 붉게 알린다. */
const SOON_DAYS = 3;

const leftText = (days: number) =>
  days ? i18n.t(`boards:${countKey("drive.bin.left", days)}`, { n: days }) : i18n.t("boards:drive.bin.leftToday");

const DriveTrash = ({ scope: { school, season }, version, changed }: { scope: TSchoolScope; version: number; changed: () => void }) => {
  const [items, setItems] = useState<TDriveTrashed[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const read = useCallback(() => DriveAPI.RTrash({ school, season }).then(setItems), [school, season]);
  useEffect(() => {
    read().catch((err) => {
      setItems([]);
      ALERT_ERROR(err);
    });
  }, [read, version]);

  const act = async (work: () => Promise<string>) => {
    setBusy(true);
    try {
      setNotice(await work());
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
      changed();
    }
  };

  const restore = (item: TDriveTrashed) =>
    act(async () => {
      const results = await DriveAPI.URestore([item.id]);
      const failure = failureText(results);
      if (failure) {
        alert(failure);
        return "";
      }
      return i18n.t(results[0]?.toTop ? "boards:drive.bin.restoredTop" : "boards:drive.bin.restored");
    });

  const purge = (targets: TDriveTrashed[], question: string) => {
    if (!window.confirm(question)) return;
    act(async () => {
      for (const { id } of targets) await DriveAPI.DItem(id);
      return "";
    });
  };

  const purgeable = (items ?? []).filter(({ can }) => can.purge);
  return (
    <div className={style.folder}>
      <header className={style.head}>
        <div className={style.path}>
          <h3 className={style.title}>{i18n.t("boards:drive.trash")}</h3>
        </div>
        {purgeable.length > 0 && (
          <button
            type="button"
            className={`${style.button} ${style.danger}`}
            disabled={busy}
            onClick={() =>
              purge(purgeable, i18n.t(`boards:${countKey("drive.bin.emptyConfirm", purgeable.length)}`, { n: purgeable.length }))
            }
          >
            <Svg type="trash" width="18px" height="18px" />
            {i18n.t("boards:drive.bin.emptyAll")}
          </button>
        )}
      </header>
      <p className={style.note}>{i18n.t("boards:drive.bin.desc")}</p>
      <p className={style.binNotice} role="status">
        {items ? notice : i18n.t("boards:drive.loading")}
      </p>
      {items?.length === 0 && <DriveEmpty icon="trash" title={i18n.t("boards:drive.bin.empty")} />}
      {Boolean(items?.length) && (
        <div className={style.table}>
          <div className={style.tableHead}>
            <span className={style.colName}>{i18n.t("boards:drive.bin.colName")}</span>
            <span className={style.colLeft}>{i18n.t("boards:drive.bin.colLeft")}</span>
            <span className={style.colActions} />
          </div>
          <ul className={style.list}>
            {items?.map((item) => {
              const days = daysLeft(item.purgeAt);
              return (
                <li key={item.id} className={`${style.item} ${style.binItem}`}>
                  <span className={style.itemMain}>
                    <DriveIcon item={item} />
                    <span className={style.itemText}>
                      <span className={style.itemName}>{item.name}</span>
                      <span className={style.itemPlace}>{item.space === MY_SPACE ? i18n.t("boards:drive.mine") : item.spaceName}</span>
                    </span>
                  </span>
                  <span className={`${style.colLeft} ${days <= SOON_DAYS ? style.error : ""}`}>{leftText(days)}</span>
                  <span className={style.colActions}>
                    {item.can.restore && (
                      <button
                        type="button"
                        className={style.button}
                        disabled={busy}
                        aria-label={i18n.t("boards:drive.bin.restoreAria", { name: item.name })}
                        onClick={() => restore(item)}
                      >
                        {i18n.t("boards:drive.bin.restore")}
                      </button>
                    )}
                    {item.can.purge && (
                      <button
                        type="button"
                        className={style.iconButton}
                        disabled={busy}
                        aria-label={i18n.t("boards:drive.bin.purgeAria", { name: item.name })}
                        title={i18n.t("boards:drive.bin.purge")}
                        onClick={() => purge([item], i18n.t("boards:drive.bin.purgeConfirm", { name: item.name }))}
                      >
                        <Svg type="trash" width="20px" height="20px" />
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};

export default DriveTrash;

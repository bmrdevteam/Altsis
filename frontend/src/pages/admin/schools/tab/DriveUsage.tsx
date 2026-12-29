/**
 * 학교 관리 — 자료 용량: 한 사람이 쓸 수 있는 내 자료의 한도와 사람마다의 사용량.
 * 관리자도 숫자만 본다. 다른 사람의 내 자료 안은 볼 수 없다.
 */
import { useEffect, useState } from "react";
import i18n from "i18n";
import { sizeText } from "components/drive/driveView";
import Panel, { PanelButton, PanelRow } from "components/panel/Panel";
import { PageActions } from "components/sideMenu/PageHead";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveUsage } from "types/drive";
import style from "./driveUsage.module.scss";

const GB = 1024 ** 3;
const CHOICES = [1, 2, 5, 10, 20, 50].map((gb) => gb * GB);
type TLimits = TDriveUsage["limits"];

type LimitRowProps = { id: string; label: string; value: number; onChange: (bytes: number) => void };

const LimitRow = ({ id, label, value, onChange }: LimitRowProps) => (
  <PanelRow label={label} htmlFor={id}>
    <select id={id} className={style.limit} value={value} onChange={(event) => onChange(Number(event.target.value))}>
      {Array.from(new Set([...CHOICES, value]))
        .sort((a, b) => a - b)
        .map((bytes) => (
          <option key={bytes} value={bytes}>
            {sizeText(bytes)}
          </option>
        ))}
    </select>
  </PanelRow>
);

const DriveUsage = ({ schoolId }: { schoolId: string }) => {
  const [usage, setUsage] = useState<TDriveUsage | null>(null);
  const [limits, setLimits] = useState<TLimits | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    DriveAPI.RUsage(schoolId)
      .then((next) => {
        if (!live) return;
        setUsage(next);
        setLimits(next.limits);
      })
      .catch((err) => live && ALERT_ERROR(err));
    return () => {
      live = false;
    };
  }, [schoolId]);

  if (!usage || !limits) return <p role="status">{i18n.t("boards:drive.loading")}</p>;

  const changed = limits.teacher !== usage.limits.teacher || limits.student !== usage.limits.student;
  const save = async () => {
    setSaving(true);
    try {
      const saved = await DriveAPI.ULimits({ school: schoolId, ...limits });
      setUsage({ ...usage, limits: saved.limits });
      setLimits(saved.limits);
      alert(SUCCESS_MESSAGE);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={style.wrap}>
      <PageActions>
        <PanelButton kind="primary" disabled={!changed || saving} onClick={save}>
          {i18n.t("admin:schools.drive.save")}
        </PanelButton>
      </PageActions>
      <Panel title={i18n.t("admin:schools.drive.limit")}>
        <LimitRow id="drive-teacher" label={i18n.t("admin:schools.drive.teacher")} value={limits.teacher} onChange={(teacher) => setLimits({ ...limits, teacher })} />
        <LimitRow id="drive-student" label={i18n.t("admin:schools.drive.student")} value={limits.student} onChange={(student) => setLimits({ ...limits, student })} />
      </Panel>
      <h3 className={style.title}>{i18n.t("admin:schools.drive.people", { total: sizeText(usage.totalBytes) })}</h3>
      {usage.people.length ? (
        <table className={style.table}>
          <thead>
            <tr>
              <th scope="col">{i18n.t("admin:schools.drive.name")}</th>
              <th scope="col">{i18n.t("admin:schools.drive.used")}</th>
            </tr>
          </thead>
          <tbody>
            {usage.people.map(({ userId, userName, bytes }) => (
              <tr key={userId}>
                <td>
                  {userName} <small>{userId}</small>
                </td>
                <td>{sizeText(bytes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={style.note}>{i18n.t("admin:schools.drive.none")}</p>
      )}
      <p className={style.note}>{i18n.t("admin:schools.drive.privacy")}</p>
    </div>
  );
};

export default DriveUsage;

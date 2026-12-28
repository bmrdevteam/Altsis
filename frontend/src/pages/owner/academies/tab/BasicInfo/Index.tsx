/**
 * @file Academy Pid Page Tab Item - BasicInfo
 *
 * @author jessie129j <jessie129j@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 * @version 1.0
 *
 */
import i18n from "i18n";
import { useState } from "react";
import Panel, { PanelButton, PanelRow, panelStyle } from "components/panel/Panel";
import { PageActions } from "components/sideMenu/PageHead";
import useUndoToast from "components/undoToast/useUndoToast";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { dateFormat, validate } from "functions/functions";
import LanguageSetting from "./LanguageSetting";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

const timeText = (value?: string) => (value ? dateFormat(new Date(value)) : "");

const Academy = ({ academyData, setAcademyData }: Props) => {
  const { AcademyAPI } = useAPIv2();
  const { show, toast } = useUndoToast();
  const [email, setEmail] = useState<string>(academyData.email ?? "");
  const [tel, setTel] = useState<string>(academyData.tel ?? "");
  const [saving, setSaving] = useState(false);

  const params = { academyId: academyData.academyId as string };
  const emailChanged = email.trim() !== (academyData.email ?? "");
  const telChanged = tel.trim() !== (academyData.tel ?? "");

  const save = async () => {
    const next = { email: email.trim() || undefined, tel: tel.trim() || undefined };
    if ((next.email && !validate("email", next.email)) || (next.tel && !validate("tel", next.tel))) {
      alert(i18n.t("owner:invalidFormat"));
      return;
    }
    setSaving(true);
    try {
      if (emailChanged) setAcademyData((await AcademyAPI.UAcademyEmail({ params, data: { email: next.email } })).academy);
      if (telChanged) setAcademyData((await AcademyAPI.UAcademyTel({ params, data: { tel: next.tel } })).academy);
      show(i18n.t("owner:saved"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSaving(false);
    }
  };

  const setActivated = async (activate: boolean) => {
    if (!window.confirm(i18n.t(activate ? "owner:basic.confirmActivate" : "owner:basic.confirmDeactivate"))) return;
    try {
      const { academy } = activate
        ? await AcademyAPI.UActivateAcademy({ params })
        : await AcademyAPI.UInactivateAcademy({ params });
      setAcademyData(academy);
      show(i18n.t("owner:saved"));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const text = (label: string, value: string) => (
    <PanelRow label={label}>
      <span className={panelStyle.value}>{value}</span>
    </PanelRow>
  );

  return (
    <>
      <PageActions>
        <PanelButton kind="primary" disabled={saving || (!emailChanged && !telChanged)} onClick={save}>
          {i18n.t("owner:action.save")}
        </PanelButton>
      </PageActions>
      <Panel>
        <PanelRow label={i18n.t("owner:col.email")} htmlFor="academy-email" wide>
          <input
            id="academy-email"
            className={panelStyle.input}
            type="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </PanelRow>
        <PanelRow label={i18n.t("owner:col.tel")} htmlFor="academy-tel" wide>
          <input
            id="academy-tel"
            className={panelStyle.input}
            type="tel"
            placeholder="000-0000-0000"
            value={tel}
            onChange={(e) => setTel(e.target.value)}
          />
        </PanelRow>
        {text(i18n.t("owner:col.academyId"), academyData.academyId)}
        {text(i18n.t("owner:col.adminId"), academyData.adminId)}
        {text(i18n.t("owner:col.adminName"), academyData.adminName)}
        {text(i18n.t("owner:col.created"), timeText(academyData.createdAt))}
        {text(i18n.t("owner:col.updated"), timeText(academyData.updatedAt))}
      </Panel>
      <LanguageSetting academyData={academyData} setAcademyData={setAcademyData} />
      <Panel>
        <PanelRow label={i18n.t("owner:basic.use")}>
          <PanelButton kind={academyData.isActivated ? "danger" : "primary"} onClick={() => setActivated(!academyData.isActivated)}>
            {i18n.t(academyData.isActivated ? "owner:action.deactivate" : "owner:action.activate")}
          </PanelButton>
        </PanelRow>
      </Panel>
      {toast}
    </>
  );
};

export default Academy;

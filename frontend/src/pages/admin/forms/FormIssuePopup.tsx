/**
 * 출력 양식의 발급 설정: 공개(교사·학생·학부모), 보기(발급본만·실시간·둘 다), 인쇄, 신청, 바로 발급, 결재선, 회람.
 * 결재선은 보드 양식 결재선과 같은 꼴(지정·고르기 단계)이다.
 */
import i18n from "i18n";
import { useEffect, useState } from "react";
import RoleToggles, { FORM_PERMISSION_ROLES, FormPermissionRole } from "components/formPermission/RoleToggles";
import Popup from "components/popup/Popup";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { alertReason } from "hooks/_message";
import useDocIssueAPI from "hooks/useDocIssueAPI";
import { readIssueSettings, TIssueSettings, TIssueView } from "types/docIssues";
import { TApprovalApprover, TApprovalCirculationMode, TApprovalLineStepDef } from "utils/approvalLine";
import { shownStepLabel } from "utils/approvalStepLabel";
import { PeoplePick, PersonPick, Seg } from "pages/docs/docUi";
import style from "pages/docs/docIssue.module.scss";

type Props = {
  form: any;
  setState: (v: boolean) => void;
  onUpdate?: () => void;
};

const MAX_STEPS = 10;

type TRoles = Record<FormPermissionRole, boolean>;

/** 저장된 열람 권한(서버 readPermissionView와 같은 기본값: 교사만) */
const readRoles = (raw: any): TRoles => ({
  teacher: raw?.teacher ?? true,
  student: raw?.student ?? false,
  parent: raw?.parent ?? false,
});

const FormIssuePopup = ({ form, setState, onUpdate }: Props) => {
  const { FormAPI, UserAPI } = useAPIv2();
  const { UFormIssue } = useDocIssueAPI();
  const { currentSchool } = useAuth();
  const [settings, setSettings] = useState<TIssueSettings>(() => readIssueSettings(form.issue));
  const [roles, setRoles] = useState<TRoles>(() => readRoles(form.permissionView));
  const [users, setUsers] = useState<TApprovalApprover[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    UserAPI.RUsers({ query: { sid: currentSchool?.school } })
      .then(({ users }) =>
        setUsers(users.map((u: any) => ({ user: u._id, userId: u.userId, userName: u.userName })))
      )
      .catch(alertReason);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const steps = settings.approvalLine.steps;
  const circulation = settings.approvalLine.circulation;
  const setSteps = (next: TApprovalLineStepDef[]) =>
    setSettings((s) => ({
      ...s,
      approvalLine: { ...s.approvalLine, steps: next.map((step, i) => ({ ...step, order: i })) },
    }));
  const patchStep = (i: number, patch: Partial<TApprovalLineStepDef>) =>
    setSteps(steps.map((step, j) => (j === i ? { ...step, ...patch } : step)));
  const setCirculation = (mode: TApprovalCirculationMode, list = circulation.users) =>
    setSettings((s) => ({
      ...s,
      approvalLine: { ...s.approvalLine, circulation: { mode, users: mode === "fixed" ? list : [] } },
    }));

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await UFormIssue(form._id, settings);
      const saved = readRoles(form.permissionView);
      const changed = FORM_PERMISSION_ROLES.filter((role) => roles[role] !== saved[role]);
      if (changed.length > 0) {
        await FormAPI.UFormPermission({
          params: { _id: form._id },
          data: Object.fromEntries(changed.map((role) => [role, roles[role]])),
        });
      }
      onUpdate?.();
      setState(false);
    } catch (err) {
      alertReason(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popup
      setState={setState}
      title={i18n.t("admin:forms.issueP.title", { title: form.title })}
      closeBtn
      contentScroll
      style={{ maxWidth: "640px", width: "100%" }}
      footer={
        <div className={style.tools} style={{ margin: 0, justifyContent: "flex-end", width: "100%" }}>
          <button className={`${style.btn} ${style.primary}`} disabled={busy} onClick={save}>
            {i18n.t("common:action.save")}
          </button>
        </div>
      }
    >
      <div className={style.kv} style={{ padding: "8px 0" }}>
        <span>{i18n.t("admin:forms.issueP.open")}</span>
        <RoleToggles value={roles} onToggle={(role) => setRoles((r) => ({ ...r, [role]: !r[role] }))} />
        <span>{i18n.t("admin:forms.issueP.view")}</span>
        <Seg<TIssueView>
          label={i18n.t("admin:forms.issueP.view")}
          value={settings.view}
          options={[
            ["issued", i18n.t("admin:forms.issueP.issuedOnly")],
            ["live", i18n.t("admin:forms.issueP.live")],
            ["both", i18n.t("admin:forms.issueP.both")],
          ]}
          onChange={(view) => setSettings((s) => ({ ...s, view }))}
        />
        <span>{i18n.t("admin:forms.issueP.print")}</span>
        <ToggleSwitch
          ariaLabel={i18n.t("admin:forms.issueP.print")}
          checked={settings.print}
          onChange={(print) => setSettings((s) => ({ ...s, print }))}
        />
        <span>{i18n.t("admin:forms.issueP.request")}</span>
        <ToggleSwitch
          ariaLabel={i18n.t("admin:forms.issueP.request")}
          checked={settings.request}
          onChange={(request) => {
            setSettings((s) => ({ ...s, request }));
            if (request && steps.length === 0) setSteps([{ order: 0, label: i18n.t("admin:forms.issueP.homeroom"), mode: "pick" }]);
          }}
        />
        <span>{i18n.t("admin:forms.issueP.direct")}</span>
        <ToggleSwitch
          ariaLabel={i18n.t("admin:forms.issueP.direct")}
          checked={settings.direct}
          onChange={(direct) => setSettings((s) => ({ ...s, direct }))}
        />
        {settings.request && (
          <>
            <span>{i18n.t("admin:forms.issueP.line")}</span>
            <div>
              <div className={style.steps}>
                {steps.map((step, i) => (
                  <div className={style.step} key={i}>
                    <b>{i + 1}</b>
                    <input
                      aria-label={i18n.t("admin:forms.issueP.stepName", { n: i + 1 })}
                      value={step.label}
                      maxLength={40}
                      onChange={(e) => patchStep(i, { label: e.target.value })}
                    />
                    <Seg<"fixed" | "pick">
                      label={i18n.t("admin:forms.issueP.stepMode", { n: i + 1 })}
                      value={step.mode}
                      options={[
                        ["fixed", i18n.t("admin:forms.issueP.fixed")],
                        ["pick", i18n.t("admin:forms.issueP.pick")],
                      ]}
                      onChange={(mode) => patchStep(i, { mode, approver: mode === "fixed" ? step.approver : undefined })}
                    />
                    <button
                      className={style.btn}
                      aria-label={i18n.t("admin:forms.issueP.stepRemove", { n: i + 1 })}
                      disabled={steps.length < 2}
                      onClick={() => setSteps(steps.filter((_, j) => j !== i))}
                    >
                      ×
                    </button>
                    {step.mode === "fixed" && (
                      <div className={style.who}>
                        <PersonPick
                          label={i18n.t("admin:forms.issueP.approver", { step: shownStepLabel(step.label) })}
                          value={step.approver}
                          candidates={users}
                          onChange={(approver) => patchStep(i, { approver })}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className={style.tools}>
                <button
                  className={style.btn}
                  disabled={steps.length >= MAX_STEPS}
                  onClick={() => setSteps([...steps, { order: steps.length, label: i18n.t("admin:forms.issueP.stepDefault", { n: steps.length + 1 }), mode: "pick" }])}
                >
                  {i18n.t("admin:forms.issueP.addStep")}
                </button>
              </div>
            </div>
            <span>{i18n.t("admin:forms.issueP.circulation")}</span>
            <div>
              <Seg<TApprovalCirculationMode>
                label={i18n.t("admin:forms.issueP.circulation")}
                value={circulation.mode}
                options={[
                  ["off", i18n.t("admin:forms.issueP.none")],
                  ["pick", i18n.t("admin:forms.issueP.pick")],
                  ["fixed", i18n.t("admin:forms.issueP.fixed")],
                ]}
                onChange={(mode) => setCirculation(mode)}
              />
              {circulation.mode === "fixed" && (
                <PeoplePick
                  label={i18n.t("admin:forms.issueP.circulators")}
                  value={circulation.users}
                  candidates={users}
                  onChange={(list) => setCirculation("fixed", list)}
                />
              )}
            </div>
          </>
        )}
      </div>
    </Popup>
  );
};

export default FormIssuePopup;

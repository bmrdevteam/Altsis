/**
 * 출력 양식의 발급 설정: 보기(발급본만·실시간·둘 다), 신청, 바로 발급, 결재선, 회람.
 * 결재선은 보드 양식 결재선과 같은 꼴(지정·고르기 단계)이다.
 */
import { useEffect, useState } from "react";
import Popup from "components/popup/Popup";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useDocIssueAPI from "hooks/useDocIssueAPI";
import { readIssueSettings, TIssueSettings, TIssueView } from "types/docIssues";
import { TApprovalApprover, TApprovalCirculationMode, TApprovalLineStepDef } from "utils/approvalLine";
import { PeoplePick, PersonPick, Seg } from "pages/docs/docUi";
import style from "pages/docs/docIssue.module.scss";

type Props = {
  form: any;
  setState: (v: boolean) => void;
  onUpdate?: () => void;
};

const MAX_STEPS = 10;

const FormIssuePopup = ({ form, setState, onUpdate }: Props) => {
  const { UserAPI } = useAPIv2();
  const { UFormIssue } = useDocIssueAPI();
  const { currentSchool } = useAuth();
  const [settings, setSettings] = useState<TIssueSettings>(() => readIssueSettings(form.issue));
  const [users, setUsers] = useState<TApprovalApprover[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    UserAPI.RUsers({ query: { sid: currentSchool?.school } })
      .then(({ users }) =>
        setUsers(users.map((u: any) => ({ user: u._id, userId: u.userId, userName: u.userName })))
      )
      .catch(ALERT_ERROR);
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
      onUpdate?.();
      setState(false);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popup
      setState={setState}
      title={`발급 - ${form.title}`}
      closeBtn
      contentScroll
      style={{ maxWidth: "640px", width: "100%" }}
      footer={
        <div className={style.tools} style={{ margin: 0, justifyContent: "flex-end", width: "100%" }}>
          <button className={`${style.btn} ${style.primary}`} disabled={busy} onClick={save}>
            저장
          </button>
        </div>
      }
    >
      <div className={style.kv} style={{ padding: "8px 0" }}>
        <span>보기</span>
        <Seg<TIssueView>
          label="보기"
          value={settings.view}
          options={[
            ["issued", "발급본만"],
            ["live", "실시간"],
            ["both", "둘 다"],
          ]}
          onChange={(view) => setSettings((s) => ({ ...s, view }))}
        />
        <span>신청</span>
        <ToggleSwitch
          ariaLabel="신청"
          checked={settings.request}
          onChange={(request) => {
            setSettings((s) => ({ ...s, request }));
            if (request && steps.length === 0) setSteps([{ order: 0, label: "담임", mode: "pick" }]);
          }}
        />
        <span>바로 발급</span>
        <ToggleSwitch
          ariaLabel="바로 발급"
          checked={settings.direct}
          onChange={(direct) => setSettings((s) => ({ ...s, direct }))}
        />
        {settings.request && (
          <>
            <span>결재선</span>
            <div>
              <div className={style.steps}>
                {steps.map((step, i) => (
                  <div className={style.step} key={i}>
                    <b>{i + 1}</b>
                    <input
                      aria-label={`${i + 1}단계 이름`}
                      value={step.label}
                      maxLength={40}
                      onChange={(e) => patchStep(i, { label: e.target.value })}
                    />
                    <Seg<"fixed" | "pick">
                      label={`${i + 1}단계 방식`}
                      value={step.mode}
                      options={[
                        ["fixed", "지정"],
                        ["pick", "고르기"],
                      ]}
                      onChange={(mode) => patchStep(i, { mode, approver: mode === "fixed" ? step.approver : undefined })}
                    />
                    <button
                      className={style.btn}
                      aria-label={`${i + 1}단계 빼기`}
                      disabled={steps.length < 2}
                      onClick={() => setSteps(steps.filter((_, j) => j !== i))}
                    >
                      ×
                    </button>
                    {step.mode === "fixed" && (
                      <div className={style.who}>
                        <PersonPick
                          label={`${step.label} 결재자`}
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
                  onClick={() => setSteps([...steps, { order: steps.length, label: `${steps.length + 1}차`, mode: "pick" }])}
                >
                  단계 추가
                </button>
              </div>
            </div>
            <span>회람</span>
            <div>
              <Seg<TApprovalCirculationMode>
                label="회람"
                value={circulation.mode}
                options={[
                  ["off", "없음"],
                  ["pick", "고르기"],
                  ["fixed", "지정"],
                ]}
                onChange={(mode) => setCirculation(mode)}
              />
              {circulation.mode === "fixed" && (
                <PeoplePick
                  label="회람자"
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

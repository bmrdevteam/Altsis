import i18n from "i18n";
import { useMemo, useRef, useState } from "react";
import Button from "components/button/Button";
import Autofill from "components/input/Autofill";
import Select from "components/select/Select";
import Table from "components/tableV2/Table";
import Panel, { SwitchRow } from "components/panel/Panel";
import { PlanHint } from "pages/owner/academies/tab/Plans/Index";
import { SetSchool } from "../../useSchoolFeatures";
import SchoolFeatureToggle from "../FeatureSettings";
import { useAuth } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";
import { useAppNavigate } from "hooks/useAppNavigate";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { notifyAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import { isSchoolOfficialItem } from "pages/alterLibrary/libraryFilters";
import {
  TAiChatKind,
  TAiLibraryItem,
  TAiRetentionInfo,
  TAlterSkillId,
  TSchool,
  TSchoolAiConfig,
  TSchoolAiPermissionException,
  TSchoolAiSkillConfig,
} from "types/schools";
import style from "./AISettings.module.scss";
import DailyAltLimits from "./DailyAltLimits";
import ChatRetention from "./ChatRetention";
import { useSchoolMembers } from "./useSchoolMembers";
import { useAiSettingsLoad } from "./useAiSettingsLoad";

/** 스킬 탭. 이름과 설명은 사전(admin:ai.skill.<id>.label|hint)에서 그릴 때 찾는다. */
const SKILLS = [
  "chat",
  "syllabus-draft",
  "evaluation-draft",
  "archive-draft",
  "document-draft",
  "document-review",
  "form-response-draft",
  "activity-draft",
  "form-draft",
  "deck-draft",
  "sheet-draft",
  "site-draft",
  "search",
] as const satisfies readonly TAlterSkillId[];

const defaultAiConfig = (): TSchoolAiConfig => ({
  permission: { teacher: false, student: false, formChat: true, exceptions: [] },
  skills: {},
});

const emptyException = (): TSchoolAiPermissionException => ({
  user: "",
  userId: "",
  userName: "",
  isAllowed: true,
});

const emptySkill = (): TSchoolAiSkillConfig => ({
  libraryItemIds: [],
});

type AiRole = "teacher" | "student" | "member" | "formChat";

type Props = {
  schoolData: TSchool;
  setSchoolData: SetSchool;
  seasonList?: Array<{ _id: string; isActivated?: boolean }>;
};

const SchoolAISettings = ({ schoolData, setSchoolData, seasonList }: Props) => {
  const { currentUser, currentSchool } = useAuth();
  const navigate = useAppNavigate();
  const { SchoolAPI } = useAPIv2();
  const canEditUsageLimits =
    isSchoolManager(currentUser, schoolData?._id || currentSchool?._id) ||
    currentUser?.auth === "owner";
  const [loading, setLoading] = useState(true);
  const [aiConfig, setAiConfig] = useState<TSchoolAiConfig>(defaultAiConfig());
  const [retentionInfo, setRetentionInfo] = useState<TAiRetentionInfo>();
  const [library, setLibrary] = useState<TAiLibraryItem[]>([]);
  const [activeSkill, setActiveSkill] = useState<TAlterSkillId>("chat");
  const [showCompliance, setShowCompliance] = useState(false);
  const exceptionDraft = useRef<TSchoolAiPermissionException>(emptyException());
  /** 추가할 때마다 올라 사람 찾는 칸을 비운다 */
  const [added, setAdded] = useState(0);
  const isRunning = !!seasonList?.some((season) => season.isActivated);

  const applyAiConfig = (nextConfig?: TSchoolAiConfig) => {
    if (!nextConfig) return;
    setAiConfig({
      ...defaultAiConfig(),
      ...nextConfig,
      permission: {
        teacher: !!nextConfig?.permission?.teacher,
        student: !!nextConfig?.permission?.student,
        member: !!nextConfig?.permission?.member,
        formChat: nextConfig?.permission?.formChat !== false,
        exceptions: nextConfig?.permission?.exceptions || [],
      },
      skills: nextConfig?.skills || {},
    });
  };

  const reload = async () => {
    const [{ aiConfig: nextConfig, retentionInfo: nextInfo }, { items }] = await Promise.all([
      SchoolAPI.RSchoolAiConfig({ params: { _id: schoolData._id } }),
      SchoolAPI.RSchoolAiLibrary({ params: { _id: schoolData._id } }),
    ]);
    applyAiConfig(nextConfig);
    setRetentionInfo(nextInfo);
    setLibrary(items || []);
  };

  useAiSettingsLoad(reload, setLoading, [schoolData._id]);

  const { options: memberOptions } = useSchoolMembers(schoolData._id, seasonList);

  const skillConfig = aiConfig.skills?.[activeSkill] || emptySkill();

  const libraryForSkill = useMemo(() => {
    return library.filter((item) => {
      if (!isSchoolOfficialItem(item)) return false;
      const tags = item.skillTags || [];
      return tags.length === 0 || tags.includes(activeSkill);
    });
  }, [library, activeSkill]);

  const savePermission = async (permission: Partial<TSchoolAiConfig["permission"]>) => {
    try {
      const { aiConfig: saved } = await SchoolAPI.USchoolAiConfig({
        params: { _id: schoolData._id },
        data: { permission },
      });
      setAiConfig((prev) => ({
        ...prev,
        permission: { ...saved.permission, formChat: saved.permission.formChat !== false },
      }));
      // 들고 있는 현재 학교도 다시 읽어, 권한을 켠 사람에게 Alter가 바로 보이게 한다(authContext).
      notifyAlterRefresh("school");
      alert(i18n.t("admin:email.saved"));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const saveRetention = async (kind: TAiChatKind, months: number) => {
    try {
      const { aiConfig: saved, retentionInfo: nextInfo } = await SchoolAPI.USchoolAiConfig({
        params: { _id: schoolData._id },
        data: { retention: { [kind]: months } },
      });
      setAiConfig((prev) => ({ ...prev, retention: saved.retention }));
      setRetentionInfo(nextInfo);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const toggleRole = (role: AiRole) => savePermission({ [role]: !aiConfig.permission[role] });

  const saveExceptions = (exceptions: TSchoolAiPermissionException[]) => savePermission({ exceptions });

  const addException = () => {
    const draft = exceptionDraft.current;
    if (!draft.user && !draft.userId) {
      alert(i18n.t("admin:ai.pickUser"));
      return;
    }
    const rest = (aiConfig.permission.exceptions || []).filter(
      (item) =>
        String(item.user) !== String(draft.user) &&
        String(item.userId) !== String(draft.userId)
    );
    exceptionDraft.current = { ...emptyException(), isAllowed: draft.isAllowed };
    setAdded((n) => n + 1);
    void saveExceptions([...rest, { ...draft }]);
  };

  const saveSkillConfig = async (
    patch: Partial<TSchoolAiSkillConfig>,
    opts?: { silent?: boolean }
  ) => {
    try {
      const nextSkill: TSchoolAiSkillConfig = {
        ...emptySkill(),
        ...skillConfig,
        ...patch,
        // 지침은 라이브러리에서만 관리. 스킬 직접 입력은 더 이상 쓰지 않음.
        instructions: "",
      };
      const { aiConfig: saved } = await SchoolAPI.USchoolAiConfig({
        params: { _id: schoolData._id },
        data: { skills: { [activeSkill]: nextSkill } },
      });
      setAiConfig((prev) => ({
        ...prev,
        skills: { ...prev.skills, ...saved.skills },
      }));
      if (!opts?.silent) {
        alert(i18n.t("admin:email.saved"));
      }
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const toggleLibrarySelect = (itemId: string) => {
    const id = String(itemId);
    const current = (skillConfig.libraryItemIds || []).map(String);
    const next = current.includes(id)
      ? current.filter((x) => x !== id)
      : [...current, id].slice(0, 20);
    void saveSkillConfig({ libraryItemIds: next }, { silent: true });
  };

  if (loading) {
    return <div className={style.loading}>{i18n.t("admin:ai.loading")}</div>;
  }

  // 학기를 운영하는 학교에서는 등록이 곧 역할이라 구성원 줄이 없다.
  const roles: [AiRole, string][] = [
    ["teacher", i18n.t("admin:ai.teacher")],
    ["student", i18n.t("admin:goals.student")],
    ["formChat", i18n.t("admin:ai.formChat")],
    ...(isRunning ? [] : [["member", i18n.t("admin:ai.member")] as [AiRole, string]]),
  ];

  /** 학원이 테스트용 AI를 쓰는 동안 학생에게는 닫힌다 */
  const isClosed = (role: AiRole) =>
    schoolData.academyFeatures?.studentAiClosed === true && (role === "student" || role === "formChat");

  return (
    <SchoolFeatureToggle
      feature="ai"
      schoolData={schoolData}
      setSchoolData={setSchoolData}
    >
      <Panel
        title={i18n.t("admin:ai.rolePerm")}
        actions={<PlanHint align="left" label={i18n.t("admin:ai.rolePerm")} text={i18n.t("admin:ai.rolePermDesc")} />}
      >
        {roles.map(([role, label]) => (
          <SwitchRow
            key={role}
            label={label}
            hint={isClosed(role) ? i18n.t("owner:ai.testClosed") : undefined}
            checked={!!aiConfig.permission[role] && !isClosed(role)}
            disabled={isClosed(role)}
            onChange={() => toggleRole(role)}
          />
        ))}
      </Panel>
      <ChatRetention retention={aiConfig.retention} info={retentionInfo} onSave={saveRetention} />
      <div className={style.root}>
        <section className={style.section}>
          <h4 className={style.sectionTitle}>
            {i18n.t("admin:ai.addException")}
          </h4>
          <div className={style.exceptionRow}>
            <Autofill
              key={added}
              onClear={() => {
                exceptionDraft.current = { ...emptyException(), isAllowed: exceptionDraft.current.isAllowed };
              }}
              placeholder={i18n.t("admin:ai.namePh")}
              style={{ minHeight: "30px", flex: "1 1 240px" }}
              options={memberOptions}
              onChange={(value: string | number) => {
                if (!value) {
                  exceptionDraft.current = {
                    ...emptyException(),
                    isAllowed: exceptionDraft.current.isAllowed,
                  };
                  return;
                }
                const next = JSON.parse(String(value));
                exceptionDraft.current = {
                  user: String(next.user || ""),
                  userId: String(next.userId || ""),
                  userName: String(next.userName || ""),
                  isAllowed: exceptionDraft.current.isAllowed,
                };
              }}
            />
            <Select
              style={{ minHeight: "30px" }}
              options={[
                { text: i18n.t("admin:ai.allowed"), value: "allow" },
                { text: i18n.t("admin:ai.denied"), value: "deny" },
              ]}
              appearence={"flat"}
              onChange={(value: string) => {
                exceptionDraft.current.isAllowed = value === "allow";
              }}
            />
            <Button
              type="ghost"
              onClick={addException}
              style={{
                borderRadius: "4px",
                height: "32px",
                boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
              }}
            >
              {i18n.t("admin:forms.addBtn")}
            </Button>
          </div>
          <h4 className={style.sectionTitle} style={{ marginTop: 24 }}>
            {i18n.t("admin:ai.exceptions")}
          </h4>
          <Table
            type="object-array"
            data={aiConfig.permission.exceptions || []}
            header={[
              {
                text: "No",
                type: "text",
                key: "tableRowIndex",
                width: "48px",
                textAlign: "center",
              },
              {
                text: "ID",
                key: "userId",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:c.name"),
                key: "userName",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:ai.status"),
                key: "isAllowed",
                width: "120px",
                textAlign: "center",
                type: "status",
                status: {
                  false: { text: i18n.t("admin:ai.denied"), color: "red" },
                  true: { text: i18n.t("admin:ai.allowed"), color: "green" },
                },
              },
              {
                text: i18n.t("admin:c.delete"),
                key: "delete",
                type: "button",
                width: "80px",
                textAlign: "center",
                onClick: (row: TSchoolAiPermissionException) => {
                  if (!window.confirm(i18n.t("admin:ai.exceptionRemoveConfirm", { name: row.userName || row.userId }))) return;
                  const next = (aiConfig.permission.exceptions || []).filter(
                    (item) =>
                      !(
                        String(item.user) === String(row.user) &&
                        String(item.userId) === String(row.userId)
                      )
                  );
                  void saveExceptions(next);
                },
                btnStyle: {
                  border: true,
                  color: "red",
                  padding: "4px",
                  round: true,
                },
              },
            ]}
          />
        </section>

        {canEditUsageLimits && currentUser?.academyId && (
          <DailyAltLimits academyId={currentUser.academyId} memberOptions={memberOptions} />
        )}

        {canEditUsageLimits && (
          <section className={style.section}>
            <button
              type="button"
              className={style.complianceSummary}
              onClick={() => setShowCompliance((v) => !v)}
              aria-expanded={showCompliance}
            >
              <div>
                <h4 className={style.sectionTitle} style={{ marginBottom: 4 }}>
                  {i18n.t("admin:ai.comp.title")}
                </h4>
                <p className={style.sectionHint} style={{ marginBottom: 0 }}>
                  {i18n.t("admin:ai.comp.intro")}
                </p>
              </div>
              <span className={style.chevron}>
                {showCompliance ? i18n.t("admin:ai.comp.fold") : i18n.t("admin:ai.comp.unfold")}
              </span>
            </button>
            {showCompliance && (
              <div className={style.complianceBody}>
                <ul>
                  <li>
                    {i18n.t("admin:ai.comp.consent")}
                  </li>
                  <li>
                    {i18n.t("admin:ai.comp.zdr")}
                  </li>
                  <li>
                    {i18n.t("admin:ai.comp.policy")}
                  </li>
                  <li>
                    {i18n.t("admin:ai.comp.guides")}{" "}
                    <a
                      href="https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={style.link}
                    >
                      OpenAI Under 18 API Guidance
                    </a>
                    {" · "}
                    <a
                      href="https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={style.link}
                    >
                      {i18n.t("admin:ai.comp.anthropic")}
                    </a>
                  </li>
                </ul>
                <p className={style.complianceFoot}>
                  {i18n.t("admin:ai.comp.foot")}
                </p>
              </div>
            )}
          </section>
        )}

        <section className={style.section}>
          <div className={style.titleRow}>
            <h4 className={style.sectionTitle}>{i18n.t("admin:ai.library")}</h4>
            <PlanHint align="left" label={i18n.t("admin:ai.library")} text={i18n.t("admin:ai.libraryDesc")} />
          </div>
          <Button
            type="ghost"
            onClick={() => {
              const academyId = currentUser?.academyId;
              const schoolId = schoolData.schoolId;
              if (academyId && schoolId) {
                navigate(`/${academyId}/${schoolId}/library`);
              } else {
                navigate("/library");
              }
            }}
          >
            {i18n.t("admin:ai.openLibrary")}
          </Button>
        </section>

        <section className={style.section}>
          <div className={style.titleRow}>
            <h4 className={style.sectionTitle}>{i18n.t("admin:ai.skills")}</h4>
            <PlanHint align="left" label={i18n.t("admin:ai.skills")} text={i18n.t("admin:ai.skillsDesc")} />
          </div>

          <div className={style.skillTabs}>
            {SKILLS.map((id) => (
              <button
                key={id}
                type="button"
                className={`${style.skillTab} ${
                  activeSkill === id ? style.skillTabActive : ""
                }`}
                onClick={() => setActiveSkill(id)}
              >
                {i18n.t(`admin:ai.skill.${id}.label` as const)}
              </button>
            ))}
          </div>

          <p className={style.sectionHint}>
            {SKILLS.filter((id) => id === activeSkill).map((id) => i18n.t(`admin:ai.skill.${id}.hint` as const))}
          </p>

          <div className={style.fieldBlock}>
            <span className={style.fieldLabel}>{i18n.t("admin:ai.itemsLabel")}</span>
            {libraryForSkill.length === 0 ? (
              <p className={style.emptyNote}>
                {i18n.t("admin:ai.noItems")}
              </p>
            ) : (
              <div className={style.listPanel}>
                {libraryForSkill.map((item) => {
                  const checked = (skillConfig.libraryItemIds || [])
                    .map(String)
                    .includes(String(item._id));
                  return (
                    <label
                      key={item._id}
                      className={`${style.listRow} ${
                        checked ? style.listRowChecked : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        className={style.listCheck}
                        checked={checked}
                        onChange={() => toggleLibrarySelect(String(item._id))}
                      />
                      <span>
                        <span className={style.listTitle}>{item.title}</span>
                        <span className={style.tagChip}>
                          {item.kind === "instruction" ? i18n.t("admin:ai.instruction") : i18n.t("admin:ai.knowledge")}
                        </span>
                        <span className={style.listMeta}>
                          {" "}
                          · {(item.content || "").slice(0, 80)}
                          {(item.content || "").length > 80 ? "…" : ""}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

        </section>
      </div>
    </SchoolFeatureToggle>
  );
};

export default SchoolAISettings;

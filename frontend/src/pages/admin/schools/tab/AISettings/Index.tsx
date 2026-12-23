import i18n from "i18n";
import { useMemo, useRef, useState } from "react";
import Button from "components/button/Button";
import Input from "components/input/Input";
import Autofill from "components/input/Autofill";
import Select from "components/select/Select";
import Table from "components/tableV2/Table";
import SchoolFeatureToggle from "../FeatureSettings";
import { useAuth } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";
import { useAppNavigate } from "hooks/useAppNavigate";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { isSchoolOfficialItem } from "pages/alterLibrary/libraryFilters";
import {
  TAiLibraryItem,
  TAlterSkillId,
  TSchool,
  TSchoolAiConfig,
  TSchoolAiPermissionException,
  TSchoolAiSkillConfig,
} from "types/schools";
import style from "./AISettings.module.scss";
import { useSeasonMembers } from "./useSeasonMembers";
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
  "search",
] as const satisfies readonly TAlterSkillId[];

const defaultAiConfig = (): TSchoolAiConfig => ({
  permission: { teacher: false, student: false, exceptions: [] },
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

type Props = {
  schoolData: TSchool;
  setSchoolData?: (data: TSchool) => void;
  seasonList?: Array<{ _id: string; year?: string; term?: string }>;
};

const SchoolAISettings = ({ schoolData, setSchoolData, seasonList }: Props) => {
  const { currentUser, currentSchool, currentSeason, patchCurrentSchool } =
    useAuth();
  const navigate = useAppNavigate();
  const { SchoolAPI, AcademyAPI } = useAPIv2();
  const canEditUsageLimits =
    isSchoolManager(currentUser, schoolData?._id || currentSchool?._id) ||
    currentUser?.auth === "owner";
  const [loading, setLoading] = useState(true);
  const [aiConfig, setAiConfig] = useState<TSchoolAiConfig>(defaultAiConfig());
  const [library, setLibrary] = useState<TAiLibraryItem[]>([]);
  const [activeSkill, setActiveSkill] = useState<TAlterSkillId>("chat");
  const [limitEnabled, setLimitEnabled] = useState(false);
  const [dailyUserAlts, setDailyUserAlts] = useState("1");
  const [showCompliance, setShowCompliance] = useState(false);
  const exceptionDraft = useRef<TSchoolAiPermissionException>(emptyException());
  const seasonId = currentSeason?._id || seasonList?.[0]?._id || "";

  const applyAiConfig = (nextConfig?: TSchoolAiConfig) => {
    if (!nextConfig) return;
    setAiConfig({
      ...defaultAiConfig(),
      ...nextConfig,
      permission: {
        teacher: !!nextConfig?.permission?.teacher,
        student: !!nextConfig?.permission?.student,
        exceptions: nextConfig?.permission?.exceptions || [],
      },
      skills: nextConfig?.skills || {},
    });
  };

  const reload = async () => {
    const academyId = currentUser?.academyId;
    const [{ aiConfig: nextConfig }, { items }, academyResult] =
      await Promise.all([
        SchoolAPI.RSchoolAiConfig({ params: { _id: schoolData._id } }),
        SchoolAPI.RSchoolAiLibrary({ params: { _id: schoolData._id } }),
        academyId
          ? AcademyAPI.RAcademy({ query: { academyId } }).catch(() => null)
          : Promise.resolve(null),
      ]);
    applyAiConfig(nextConfig);
    setLibrary(items || []);
    const limits = academyResult?.academy?.aiUsageLimits;
    setLimitEnabled(!!limits?.enabled);
    const TOKENS_PER_ALT = 10000;
    const alts =
      limits?.dailyUserAlts ??
      (limits?.monthlyUserTokens != null
        ? Number(limits.monthlyUserTokens) / TOKENS_PER_ALT
        : 1);
    setDailyUserAlts(String(alts > 0 ? alts : 1));
  };

  const saveUsageLimits = async () => {
    const academyId = currentUser?.academyId;
    if (!academyId) {
      alert(i18n.t("admin:ai.noAcademy"));
      return;
    }
    const alts = Math.round(Math.max(0, Number(dailyUserAlts) || 0) * 10000) / 10000;
    if (limitEnabled && alts <= 0) {
      alert(i18n.t("admin:ai.limitNeedsValue"));
      return;
    }
    try {
      await AcademyAPI.UAcademyAiUsageLimits({
        params: { academyId },
        data: {
          enabled: limitEnabled,
          dailyUserAlts: alts,
        },
      });
      alert(i18n.t("admin:email.saved"));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  useAiSettingsLoad(reload, setLoading, [schoolData._id, currentUser?.academyId]);

  const { options: memberOptions } = useSeasonMembers(schoolData._id, seasonId);

  const skillConfig = aiConfig.skills?.[activeSkill] || emptySkill();

  const libraryForSkill = useMemo(() => {
    return library.filter((item) => {
      if (!isSchoolOfficialItem(item)) return false;
      const tags = item.skillTags || [];
      return tags.length === 0 || tags.includes(activeSkill);
    });
  }, [library, activeSkill]);

  const savePermission = async (role: "teacher" | "student") => {
    try {
      const next = {
        ...aiConfig.permission,
        [role]: !aiConfig.permission[role],
      };
      const { aiConfig: saved } = await SchoolAPI.USchoolAiConfig({
        params: { _id: schoolData._id },
        data: { permission: next },
      });
      setAiConfig((prev) => ({ ...prev, permission: saved.permission }));
      if (currentSchool?._id === schoolData._id) {
        patchCurrentSchool({
          aiConfig: {
            ...(currentSchool.aiConfig || {}),
            ...saved,
            permission: saved.permission,
          },
        });
      }
      alert(i18n.t("admin:email.saved"));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const saveExceptions = async (exceptions: TSchoolAiPermissionException[]) => {
    try {
      const { aiConfig: saved } = await SchoolAPI.USchoolAiConfig({
        params: { _id: schoolData._id },
        data: {
          permission: {
            teacher: aiConfig.permission.teacher,
            student: aiConfig.permission.student,
            exceptions,
          },
        },
      });
      setAiConfig((prev) => ({ ...prev, permission: saved.permission }));
      if (currentSchool?._id === schoolData._id) {
        patchCurrentSchool({
          aiConfig: {
            ...(currentSchool.aiConfig || {}),
            ...saved,
            permission: saved.permission,
          },
        });
      }
      alert(i18n.t("admin:email.saved"));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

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

  return (
    <SchoolFeatureToggle
      featureKey="aiEnabled"
      label={i18n.t("admin:ai.enable")}
      description={i18n.t("admin:ai.enableDesc")}
      schoolData={schoolData}
      setSchoolData={setSchoolData}
    >
      <div className={style.root}>
        <section className={style.section}>
          <h4 className={style.sectionTitle}>{i18n.t("admin:ai.rolePerm")}</h4>
          <p className={style.sectionHint}>
            {i18n.t("admin:ai.rolePermDesc")}
          </p>
          <Table
            type="object-array"
            data={[
              {
                role: "teacher",
                label: i18n.t("admin:ai.teacher"),
                enabled: aiConfig.permission.teacher,
              },
              {
                role: "student",
                label: i18n.t("admin:goals.student"),
                enabled: aiConfig.permission.student,
              },
            ]}
            header={[
              {
                text: i18n.t("admin:ai.role"),
                key: "label",
                width: "120px",
                textAlign: "center",
                type: "text",
              },
              {
                text: i18n.t("admin:ai.canUse"),
                key: "enabled",
                width: "120px",
                textAlign: "center",
                type: "status",
                status: {
                  false: {
                    text: "N",
                    color: "red",
                    onClick: (e: any) => savePermission(e.role),
                  },
                  true: {
                    text: "Y",
                    color: "green",
                    onClick: (e: any) => savePermission(e.role),
                  },
                },
              },
            ]}
          />
          <h4 className={style.sectionTitle} style={{ marginTop: 24 }}>
            {i18n.t("admin:ai.addException")}
          </h4>
          <div className={style.exceptionRow}>
            <Autofill
              placeholder={i18n.t("admin:ai.namePh")}
              style={{ minHeight: "30px", flex: 1 }}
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

        {canEditUsageLimits && (
          <section className={style.section}>
            <h4 className={style.sectionTitle}>{i18n.t("admin:ai.dailyLimit")}</h4>
            <p className={style.sectionHint}>
              {i18n.t("admin:ai.dailyLimitDesc")}
            </p>
            <label className={style.limitToggle}>
              <input
                type="checkbox"
                checked={limitEnabled}
                onChange={(e) => setLimitEnabled(e.target.checked)}
              />
              <span>{i18n.t("admin:ai.useLimit")}</span>
            </label>
            <div className={style.limitField}>
              <Input
                appearence="flat"
                type="number"
                label={i18n.t("admin:ai.limitLabel")}
                placeholder="1"
                value={dailyUserAlts}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  setDailyUserAlts(e.target.value);
                }}
                disabled={!limitEnabled}
              />
            </div>
            <div className={style.limitActions}>
              <Button type="ghost" onClick={saveUsageLimits}>
                {i18n.t("admin:ai.saveLimit")}
              </Button>
            </div>
          </section>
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
          <h4 className={style.sectionTitle}>{i18n.t("admin:ai.library")}</h4>
          <p className={style.sectionHint}>
            {i18n.t("admin:ai.libraryDesc")}
          </p>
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
          <h4 className={style.sectionTitle}>{i18n.t("admin:ai.skills")}</h4>
          <p className={style.sectionHint}>
            {i18n.t("admin:ai.skillsDesc")}
          </p>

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

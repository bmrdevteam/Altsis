import i18n from "i18n";
import { useRef, useState } from "react";
import Button from "components/button/Button";
import { PlanHint } from "pages/owner/academies/tab/Plans/Index";
import Autofill from "components/input/Autofill";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDatabase from "hooks/useDatabase";
import { intlLocale } from "i18n/format";
import type { TAiUsageLimitSummary, TAiUserLimit, TAltLimitRole } from "types/academies";
import { ALT_ROLES, altsOf, draftOf, fullUse, questionsFor, SCHOOL_DAYS, TAltDraft } from "./altLimitModel";
import { useAiSettingsLoad } from "./useAiSettingsLoad";
import section from "./AISettings.module.scss";
import style from "./DailyAltLimits.module.scss";

type Props = {
  academyId: string;
  /** 따로 정할 사람 고르기 칸(useSeasonMembers) */
  memberOptions: { text: string; value: string }[];
};

type TUserDraft = Omit<TAiUserLimit, "dailyAlts"> & { alts: string };

const ROLE_LABEL = {
  manager: "admin:ai.alt.manager",
  teacher: "admin:goals.teacher",
  student: "admin:goals.student",
} as const satisfies Record<TAltLimitRole, string>;
const count = (n: number) => Math.round(n).toLocaleString(intlLocale());

/** 학교 관리 > AI: 역할별 1인당 하루 Alt와, 역할과 다르게 정한 사람. */
const DailyAltLimits = ({ academyId, memberOptions }: Props) => {
  const database = useDatabase();
  const location = `academies/${academyId}/ai/usage-limits`;
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<TAiUsageLimitSummary | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [draft, setDraft] = useState<TAltDraft>({ manager: "", teacher: "", student: "" });
  const [users, setUsers] = useState<TUserDraft[]>([]);
  const picked = useRef("");

  const reload = async () => {
    const next: TAiUsageLimitSummary = await database.R({ location });
    setSummary(next);
    setEnabled(next.limits.enabled);
    setDraft(draftOf(next));
    setUsers(next.limits.users.map(({ dailyAlts, ...user }) => ({ ...user, alts: String(dailyAlts) })));
  };
  useAiSettingsLoad(reload, setLoading, [academyId]);

  const addUser = () => {
    if (!picked.current) return;
    const { user, userId, userName, role } = JSON.parse(picked.current);
    if (users.some((row) => row.user === user)) return;
    setUsers([...users, { user, userId, userName, alts: draft[role === "teacher" ? "teacher" : "student"] }]);
  };

  const save = async () => {
    if ((enabled && ALT_ROLES.some((role) => altsOf(draft[role]) <= 0)) || users.some((row) => altsOf(row.alts) <= 0)) {
      alert(i18n.t("admin:ai.limitNeedsValue"));
      return;
    }
    try {
      await database.U({
        location,
        data: {
          enabled,
          roles: { manager: altsOf(draft.manager), teacher: altsOf(draft.teacher), student: altsOf(draft.student) },
          users: users.map(({ alts, ...user }) => ({ ...user, dailyAlts: altsOf(alts) })),
        },
      });
      alert(i18n.t("admin:email.saved"));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  if (loading || !summary) return null;
  const { counts, monthlyLimitAlts, altRate } = summary;
  const total = ALT_ROLES.reduce((sum, role) => sum + fullUse(draft, counts, role), 0);

  return (
    <section className={section.section}>
      <div className={style.head}>
        <div className={section.titleRow}>
          <h4 className={section.sectionTitle}>{i18n.t("admin:ai.dailyLimit")}</h4>
          <PlanHint align="left" label={i18n.t("admin:ai.dailyLimit")} text={i18n.t("admin:ai.dailyLimitDesc")} />
        </div>
        <ToggleSwitch checked={enabled} ariaLabel={i18n.t("admin:ai.useLimit")} onChange={setEnabled} />
      </div>
      <div className={style.scroll}>
        <table className={style.table}>
          <thead>
            <tr>
              <th scope="col">{i18n.t("admin:ai.role")}</th>
              <th scope="col">{i18n.t("admin:ai.alt.perDay")}</th>
              <th scope="col">{i18n.t("admin:ai.alt.canDo")}</th>
              <th scope="col">{i18n.t("admin:ai.alt.people")}</th>
              <th scope="col">{i18n.t("admin:ai.alt.fullUse", { n: SCHOOL_DAYS })}</th>
            </tr>
          </thead>
          <tbody>
            {ALT_ROLES.map((role) => (
              <tr key={role}>
                <th scope="row">{i18n.t(ROLE_LABEL[role])}</th>
                <td>
                  <input
                    className={style.number}
                    type="number"
                    min={1}
                    inputMode="numeric"
                    aria-label={i18n.t("admin:ai.alt.perDayOf", { who: i18n.t(ROLE_LABEL[role]) })}
                    value={draft[role]}
                    disabled={!enabled}
                    onChange={(e) => setDraft({ ...draft, [role]: e.target.value })}
                  />
                </td>
                <td>{i18n.t("admin:ai.alt.questions", { n: count(questionsFor(altsOf(draft[role]), altRate)) })}</td>
                <td>{i18n.t("admin:c.people", { n: count(counts[role]) })}</td>
                <td>{count(fullUse(draft, counts, role))} Alt</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {enabled && monthlyLimitAlts != null && total > monthlyLimitAlts && (
        <p className={style.notice} role="status">
          {i18n.t("admin:ai.alt.overMonth", { total: count(total), limit: count(monthlyLimitAlts) })}
        </p>
      )}
      <h5 className={style.subTitle}>{i18n.t("admin:ai.alt.byPerson")}</h5>
      {users.map((row) => (
        <div key={row.user} className={style.person}>
          <span className={style.name}>
            {row.userName} ({row.userId})
          </span>
          <input
            className={style.number}
            type="number"
            min={1}
            inputMode="numeric"
            aria-label={i18n.t("admin:ai.alt.perDayOf", { who: row.userName })}
            value={row.alts}
            disabled={!enabled}
            onChange={(e) => setUsers(users.map((one) => (one.user === row.user ? { ...one, alts: e.target.value } : one)))}
          />
          <Button type="ghost" onClick={() => setUsers(users.filter((one) => one.user !== row.user))}>
            {i18n.t("admin:c.delete")}
          </Button>
        </div>
      ))}
      <div className={section.exceptionRow}>
        <Autofill
          placeholder={i18n.t("admin:ai.namePh")}
          style={{ minHeight: "30px", flex: 1 }}
          options={memberOptions}
          onChange={(value: string | number) => {
            picked.current = String(value || "");
          }}
        />
        <Button type="ghost" onClick={addUser}>
          {i18n.t("admin:forms.addBtn")}
        </Button>
      </div>
      <div className={style.actions}>
        <Button type="ghost" onClick={save}>
          {i18n.t("admin:ai.saveLimit")}
        </Button>
      </div>
    </section>
  );
};

export default DailyAltLimits;

/**
 * Alter 스킬: 선생님이 만드는 절차문과 읽기 도구 묶음.
 * 학교는 지금 학기로 정한다. 다른 선생님이 공유한 스킬은 읽기만 하고 쓸 수 있다.
 */

import { messageFromResponseOrError } from "hooks/_message";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import { alterToolLabel } from "utils/alterToolLabel";
import { ChangeEvent, useEffect, useRef, useState } from "react";
import { isAlterStudent } from "pages/boards/altBoard/formAiPermission";
import style from "style/pages/settings/settings.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import {
  TAlterCustomSkill,
  TAlterCustomSkillVersion,
  TAlterCustomSkillVisibility,
} from "types/alterSkills";
import {
  creatableVisibilities,
  DEFAULT_SKILL_LIMITS,
  emptySkillForm,
  formFromSkill,
  parseSkillImport,
  SKILL_IMPORT_MAX_BYTES,
  skillExportData,
  skillExportFilename,
  SkillLimits,
  skillFormError,
  skillLineDiff,
  skillVersionChanges,
  skillVersionTitle,
  skillVisibilityLabel,
  skillWarningLabel,
  sortSkills,
  toggleSkillTool,
} from "./skillSettingsModel";
import useDraftSwitch from "hooks/useDraftSwitch";
import FormCardHead from "./FormCardHead";

const errorMessage = messageFromResponseOrError;

const warningNotice = () => i18n.t("settings:skill.warningNotice");

const SkillSettings = () => {
  const { currentUser, currentSchool, currentRegistration, currentSeason } = useAuth();
  const { AlterSkillAPI } = useAPIv2();
  const seasonId = currentSeason?._id || "";
  const [skills, setSkills] = useState<TAlterCustomSkill[]>([]);
  const [tools, setTools] = useState<{ name: string; label: string }[]>([]);
  const [limits, setLimits] = useState<SkillLimits>(DEFAULT_SKILL_LIMITS);
  const [isStaff, setIsStaff] = useState(false);
  const [form, setForm] = useState(emptySkillForm());
  const [visibility, setVisibility] = useState<TAlterCustomSkillVisibility>("personal");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLParagraphElement>(null); // 알림과 고치는 칸은 위에 있다. 아래에서 누른 사람을 그리로 데려간다(#2666)
  const showTop = () => top.current?.scrollIntoView?.({ block: "center" });
  // 학교 관리자처럼 교사 등록이 없어도 다룰 수 있는 경우가 있어, 학생만 화면에서 거르고 나머지는 서버가 정한다.
  const isStudent = isAlterStudent({ role: currentRegistration?.role, user: currentUser, schoolId: currentSchool?._id });
  const [denied, setDenied] = useState(false);
  const allowed = !isStudent && !denied;

  const apply = (data: Awaited<ReturnType<typeof AlterSkillAPI.RAlterSkills>>) => {
    setSkills(sortSkills(data.skills || []));
    setTools(data.tools || []);
    if (data.limits) setLimits(data.limits);
    setIsStaff(!!data.isStaff);
  };

  const load = async () => apply(await AlterSkillAPI.RAlterSkills({ query: { season: seasonId } }));

  useEffect(() => {
    // 학기가 바뀌면 이전 학기 목록과 고치던 내용을 비운다.
    setSkills([]);
    reset();
    setError(""); setNotice("");
    setDenied(false);
    if (isStudent || !seasonId) return;
    let cancelled = false;
    AlterSkillAPI.RAlterSkills({ query: { season: seasonId } })
      .then((data) => {
        if (!cancelled) apply(data);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.response?.status === 403) setDenied(true);
        else setError(errorMessage(err, i18n.t("settings:skill.loadFailed")));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent, seasonId]);

  /** 새 오류를 띄울 때는 앞의 성공 안내를 지운다. 둘이 함께 보이면 무엇이 됐는지 헷갈린다. */
  const fail = (message: string) => {
    setNotice(""); setError(message); showTop();
  };

  const draft = useDraftSwitch(form); // 쓰던 스킬을 묻지 않고 버리지 않는다(#2666)
  const reset = () => {
    setEditing(null);
    setForm(emptySkillForm()); draft.settle(emptySkillForm());
    setVisibility("personal");
  };

  // 저장은 됐는데 목록을 다시 못 읽은 경우를 저장 실패로 보이지 않게 나눈다.
  const run = async <T,>(
    action: () => Promise<T>,
    done: string | ((result: T) => string),
    fallback: string
  ) => {
    setBusy(true);
    setError("");
    setNotice("");
    let result: T;
    try {
      result = await action();
    } catch (err) {
      fail(errorMessage(err, fallback));
      setBusy(false);
      return;
    }
    setNotice(typeof done === "function" ? done(result) : done); showTop();
    try {
      await load();
    } catch {
      setError(i18n.t("settings:act.reloadFailed"));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const problem = skillFormError(form, limits);
    if (problem) {
      fail(problem);
      return;
    }
    const saved = editing ? i18n.t("settings:skill.updated") : i18n.t("settings:skill.created");
    void run(
      async () => {
        const { skill } = editing
          ? await AlterSkillAPI.UAlterSkill({
              params: { id: editing },
              data: { ...form, season: seasonId },
            })
          : await AlterSkillAPI.CAlterSkill({ data: { ...form, season: seasonId, visibility } });
        reset();
        return skill;
      },
      (skill) => (skill?.warnings?.length ? `${saved} ${warningNotice()}` : saved),
      i18n.t("settings:act.saveFailed")
    );
  };

  const remove = (skill: TAlterCustomSkill) => {
    if (!window.confirm(i18n.t("settings:skill.confirmErase", { name: skill.name }))) return;
    void run(
      async () => {
        await AlterSkillAPI.DAlterSkill({ params: { id: skill._id }, query: { season: seasonId } });
        if (editing === skill._id) reset();
      },
      i18n.t("settings:skill.erased"),
      i18n.t("settings:act.eraseFailed")
    );
  };

  const promote = (skill: TAlterCustomSkill) => {
    if (!window.confirm(i18n.t("settings:skill.confirmPromote", { name: skill.name }))) return;
    void run(
      () => AlterSkillAPI.CAlterSkillPromote({ params: { id: skill._id }, data: { season: seasonId } }),
      i18n.t("settings:skill.promoted"),
      i18n.t("settings:skill.promoteFailed")
    );
  };

  const revert = (skill: TAlterCustomSkill, version: TAlterCustomSkillVersion) => {
    if (!window.confirm(i18n.t("settings:skill.confirmRevert", { name: skill.name }))) return;
    void run(
      async () => {
        const { skill: back } = await AlterSkillAPI.CAlterSkillRevert({
          params: { id: skill._id },
          data: { season: seasonId, version: version._id },
        });
        if (editing === skill._id) reset();
        return back;
      },
      (back) => (back?.warnings?.length ? `${i18n.t("settings:skill.reverted")} ${warningNotice()}` : i18n.t("settings:skill.reverted")),
      i18n.t("settings:skill.revertFailed")
    );
  };

  const startEdit = (skill: TAlterCustomSkill) => {
    if (!draft.canReplace()) return;
    setEditing(skill._id);
    setForm(formFromSkill(skill)); draft.settle(formFromSkill(skill));
    setError(""); setNotice(""); showTop();
  };

  // 내보내기는 고칠 수 있는 스킬만. 양식 내보내기처럼 만든 사람·학교 정보는 넣지 않는다.
  const exportSkill = (skill: TAlterCustomSkill) => {
    const blob = new Blob([JSON.stringify(skillExportData(skill), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = skillExportFilename(skill.name);
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  // 가져온 파일은 새 스킬 칸만 채운다. 다른 사람이 쓴 절차라 읽어 보고 저장하게 한다.
  const importSkill = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > SKILL_IMPORT_MAX_BYTES) {
      fail(i18n.t("settings:skill.fileTooBig"));
      return;
    }
    const hasDraft = !editing && (form.name.trim() || form.prompt.trim());
    if (hasDraft && !window.confirm(i18n.t("settings:skill.confirmReplaceDraft"))) return;
    setError("");
    setNotice("");
    let text = "";
    try {
      text = await file.text();
    } catch {
      setError(i18n.t("settings:skill.readFailed"));
      return;
    }
    const result = parseSkillImport(
      text,
      tools.map((tool) => tool.name),
      limits
    );
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setEditing(null);
    setVisibility("personal");
    setForm(result.form);
    setNotice(
      i18n.t("settings:skill.imported", { name: result.form.name }) +
        (result.droppedTools ? ` ${i18n.t(countKey("settings:skill.importDropped", result.droppedTools), { n: result.droppedTools })}` : "") +
        (result.tooLong ? ` ${i18n.t("settings:skill.importTooLong")}` : "")
    );
  };

  if (!allowed) {
    return (
      <div className={style.settings_container}>
        <p className={style.alter_empty}>{i18n.t("settings:skill.staffOnly")}</p>
      </div>
    );
  }

  if (!seasonId) {
    return (
      <div className={style.settings_container}>
        <p className={style.alter_empty}>{i18n.t("settings:skill.pickSeason")}</p>
      </div>
    );
  }

  // 목록에 없는 도구(지금은 쓸 수 없는 도구)는 전처럼 id 그대로 보인다.
  const toolLabel = (name: string) => ((label) => (label ? alterToolLabel(name, label) : name))(tools.find((tool) => tool.name === name)?.label);

  return (
    <div className={style.settings_container}>
      <p ref={top} className={style.alter_intro}>{i18n.t("settings:skill.intro")}</p>
      {error ? (
        <p className={style.routine_error} role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className={style.routine_notice} role="status">
          {notice}
        </p>
      ) : null}

      <div className={style.routine_card}>
        <FormCardHead title={editing ? i18n.t("settings:skill.editTitle") : i18n.t("settings:skill.newTitle")}>
          <button type="button" className={style.btn_primary} onClick={save} disabled={busy || !form.name.trim() || !form.prompt.trim()}>
            {i18n.t("settings:act.save")}
          </button>
          {editing ? (
            <button type="button" onClick={reset}>
              {i18n.t("settings:act.cancel")}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => importInput.current?.click()}
              disabled={busy || tools.length === 0}
            >
              {i18n.t("settings:skill.import")}
            </button>
          )}
          <input
            ref={importInput}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label={i18n.t("settings:skill.fileAria")}
            onChange={(e) => void importSkill(e)}
          />
        </FormCardHead>
        <label className={style.routine_label}>
          {i18n.t("settings:skill.name")}
          <input
            value={form.name}
            maxLength={limits.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={i18n.t("settings:skill.namePlaceholder")}
          />
        </label>
        <label className={style.routine_label}>
          {i18n.t("settings:skill.when")}
          <input
            value={form.when}
            maxLength={limits.when}
            onChange={(e) => setForm({ ...form, when: e.target.value })}
            placeholder={i18n.t("settings:skill.whenPlaceholder")}
          />
        </label>
        <label className={style.routine_label}>
          {i18n.t("settings:skill.procedure")}
          <textarea
            aria-describedby="skill-prompt-count"
            value={form.prompt}
            maxLength={limits.prompt}
            onChange={(e) => setForm({ ...form, prompt: e.target.value })}
            placeholder={i18n.t("settings:skill.procedurePlaceholder")}
            rows={6}
          />
        </label>
        <p id="skill-prompt-count" className={style.routine_help}>
          {i18n.t("settings:skill.promptCount", { len: form.prompt.length, max: limits.prompt })}
        </p>
        <div className={style.routine_label}>
          <span id="skill-tools-label">
            {i18n.t("settings:skill.toolsLabel", { n: form.tools.length, max: limits.tools })}
          </span>
          <div className={style.skill_tools} role="group" aria-labelledby="skill-tools-label">
            {tools.map((tool) => (
              <label key={tool.name}>
                <input
                  type="checkbox"
                  checked={form.tools.includes(tool.name)}
                  disabled={!form.tools.includes(tool.name) && form.tools.length >= limits.tools}
                  onChange={() =>
                    setForm({ ...form, tools: toggleSkillTool(form.tools, tool.name, limits.tools) })
                  }
                />
                {alterToolLabel(tool.name, tool.label)}
              </label>
            ))}
          </div>
        </div>
        {!editing ? (
          <label className={style.routine_label}>
            {i18n.t("settings:skill.visibilityLabel")}
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as TAlterCustomSkillVisibility)}
            >
              {creatableVisibilities(isStaff).map((value) => (
                <option key={value} value={value}>
                  {skillVisibilityLabel(value)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <p className={style.routine_help}>{i18n.t(limits.perUser === 1 ? "settings:skill.perUserOne" : "settings:skill.perUserMany", { n: limits.perUser })}</p>
      </div>

      <div className={style.alter_list_head}>
        <span className={style.alter_list_title}>{i18n.t("settings:skill.list")}</span>
        <span className={style.alter_count}>{skills.length}</span>
      </div>
      {skills.length === 0 ? <p className={style.alter_empty}>{i18n.t("settings:skill.empty")}</p> : null}
      <ul className={style.memory_list} aria-label={i18n.t("settings:skill.listAria")}>
        {skills.map((skill) => (
          <li
            key={skill._id}
            className={`${style.routine_card} ${style.alter_item} ${
              editing === skill._id ? style.alter_item_editing : ""
            }`}
          >
            <div className={style.alter_item_head}>
              <strong className={style.alter_item_title}>{skill.name}</strong>
              <span className={style.alter_badge}>{skillVisibilityLabel(skill.visibility)}</span>
            </div>
            {skill.when ? <p className={style.alter_meta}>{skill.when}</p> : null}
            {skill.mine || skill.ownerName ? (
              <p className={style.alter_meta}>{skill.mine ? i18n.t("settings:skill.mine") : skill.ownerName}</p>
            ) : null}
            {skill.tools.length ? (
              <ul className={style.alter_chips} aria-label={i18n.t("settings:skill.toolsAria", { name: skill.name })}>
                {skill.tools.map((name) => (
                  <li key={name}>{toolLabel(name)}</li>
                ))}
              </ul>
            ) : null}
            {skill.warnings?.length ? (
              <div className={style.routine_notice} role="note" aria-label={i18n.t("settings:skill.warningsAria", { name: skill.name })}>
                <strong>{i18n.t("settings:skill.warnings")}</strong>
                <ul>
                  {skill.warnings.map((warning) => (
                    <li key={warning.code}>
                      {skillWarningLabel(warning.code, warning.label)}: 「{warning.excerpt}」
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {skill.canEdit && skill.versions?.length ? (
              <details className={style.alter_meta}>
                <summary>{i18n.t(countKey("settings:skill.versions", skill.versions.length), { n: skill.versions.length })}</summary>
                <ul aria-label={i18n.t("settings:skill.versionsAria", { name: skill.name })}>
                  {skill.versions.map((version) => (
                    <li key={version._id}>
                      <div>{skillVersionTitle(version)}</div>
                      <ul>
                        {skillVersionChanges(version, skill, toolLabel).map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                      {version.prompt !== skill.prompt ? (
                        <details>
                          <summary>{i18n.t("settings:skill.compare")}</summary>
                          <pre aria-label={i18n.t("settings:skill.compare")}>
                            {skillLineDiff(version.prompt, skill.prompt)
                              .map(
                                (line) =>
                                  `${i18n.t(`settings:skill.diff.${line.kind}` as const)} │ ${line.text}`
                              )
                              .join("\n")}
                          </pre>
                        </details>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => revert(skill, version)}
                        disabled={busy}
                        aria-label={i18n.t("settings:skill.revertAria", { title: skillVersionTitle(version) })}
                      >
                        {i18n.t("settings:skill.revert")}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
            <div className={style.routine_actions}>
              {skill.canEdit ? (
                <>
                  <button
                    type="button"
                    onClick={() => startEdit(skill)}
                    disabled={busy}
                    aria-label={i18n.t("settings:act.fixAria", { name: skill.name })}
                  >
                    {i18n.t("settings:act.fix")}
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSkill(skill)}
                    aria-label={i18n.t("settings:skill.exportAria", { name: skill.name })}
                  >
                    {i18n.t("settings:skill.export")}
                  </button>
                  <button
                    type="button"
                    className={style.btn_danger}
                    onClick={() => remove(skill)}
                    disabled={busy}
                    aria-label={i18n.t("settings:act.eraseAria", { name: skill.name })}
                  >
                    {i18n.t("settings:act.erase")}
                  </button>
                </>
              ) : null}
              {skill.canPromote ? (
                <button
                  type="button"
                  onClick={() => promote(skill)}
                  disabled={busy}
                  aria-label={i18n.t("settings:skill.promoteAria", { name: skill.name })}
                >
                  {i18n.t("settings:skill.promote")}
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default SkillSettings;

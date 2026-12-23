/**
 * Alter 스킬: 선생님이 만드는 절차문과 읽기 도구 묶음.
 * 학교는 지금 학기로 정한다. 다른 선생님이 공유한 스킬은 읽기만 하고 쓸 수 있다.
 */

import { ChangeEvent, useEffect, useRef, useState } from "react";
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
  sortSkills,
  toggleSkillTool,
} from "./skillSettingsModel";
import useDraftSwitch from "hooks/useDraftSwitch";

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

const warningNotice = "숨은 지시로 보이는 말이 있어 목록에 표시했습니다. 읽어 보고 필요하면 고치세요.";

const SkillSettings = () => {
  const { currentUser, currentRegistration, currentSeason } = useAuth();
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
  // 학교 관리자처럼 교사 등록이 없어도 다룰 수 있는 경우가 있어, 학생만 화면에서 거르고 나머지는 서버가 정한다.
  const isStudentOnly =
    currentRegistration?.role === "student" &&
    !["owner", "admin", "manager"].includes(String(currentUser?.auth || ""));
  const [denied, setDenied] = useState(false);
  const allowed = !isStudentOnly && !denied;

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
    if (isStudentOnly || !seasonId) return;
    let cancelled = false;
    AlterSkillAPI.RAlterSkills({ query: { season: seasonId } })
      .then((data) => {
        if (!cancelled) apply(data);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.response?.status === 403) setDenied(true);
        else setError(errorMessage(err, "스킬을 불러오지 못했습니다."));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudentOnly, seasonId]);

  /** 새 오류를 띄울 때는 앞의 성공 안내를 지운다. 둘이 함께 보이면 무엇이 됐는지 헷갈린다. */
  const fail = (message: string) => {
    setNotice("");
    setError(message);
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
      setError(errorMessage(err, fallback));
      setBusy(false);
      return;
    }
    setNotice(typeof done === "function" ? done(result) : done);
    try {
      await load();
    } catch {
      setError("목록을 새로 불러오지 못했습니다. 화면을 새로 고쳐 주세요.");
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
    const saved = editing ? "스킬을 고쳤습니다." : "스킬을 만들었습니다.";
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
      (skill) => (skill?.warnings?.length ? `${saved} ${warningNotice}` : saved),
      "저장하지 못했습니다."
    );
  };

  const remove = (skill: TAlterCustomSkill) => {
    if (!window.confirm(`'${skill.name}' 스킬을 지울까요?`)) return;
    void run(
      async () => {
        await AlterSkillAPI.DAlterSkill({ params: { id: skill._id }, query: { season: seasonId } });
        if (editing === skill._id) reset();
      },
      "스킬을 지웠습니다.",
      "지우지 못했습니다."
    );
  };

  const promote = (skill: TAlterCustomSkill) => {
    if (!window.confirm(`'${skill.name}' 스킬을 학교 공식 스킬로 올릴까요?`)) return;
    void run(
      () => AlterSkillAPI.CAlterSkillPromote({ params: { id: skill._id }, data: { season: seasonId } }),
      "학교 공식 스킬로 올렸습니다.",
      "올리지 못했습니다."
    );
  };

  const revert = (skill: TAlterCustomSkill, version: TAlterCustomSkillVersion) => {
    if (!window.confirm(`'${skill.name}' 스킬을 이 판으로 되돌릴까요? 지금 내용은 이전 판으로 남습니다.`)) {
      return;
    }
    void run(
      async () => {
        const { skill: back } = await AlterSkillAPI.CAlterSkillRevert({
          params: { id: skill._id },
          data: { season: seasonId, version: version._id },
        });
        if (editing === skill._id) reset();
        return back;
      },
      (back) => (back?.warnings?.length ? `이전 판으로 되돌렸습니다. ${warningNotice}` : "이전 판으로 되돌렸습니다."),
      "되돌리지 못했습니다."
    );
  };

  const startEdit = (skill: TAlterCustomSkill) => {
    if (!draft.canReplace()) return;
    setEditing(skill._id);
    setForm(formFromSkill(skill)); draft.settle(formFromSkill(skill));
    setError(""); setNotice("");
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
      fail("파일이 너무 큽니다.");
      return;
    }
    const hasDraft = !editing && (form.name.trim() || form.prompt.trim());
    if (hasDraft && !window.confirm("새 스킬 칸에 쓰던 내용을 가져온 스킬로 바꿀까요?")) return;
    setError("");
    setNotice("");
    let text = "";
    try {
      text = await file.text();
    } catch {
      setError("파일을 읽지 못했습니다.");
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
      `새 스킬 칸에 「${result.form.name}」 스킬을 채웠습니다. 절차를 읽어 보고 저장하세요.` +
        (result.droppedTools
          ? ` 이 학교에서 쓸 수 없거나 상한을 넘는 도구 ${result.droppedTools}개는 뺐습니다.`
          : "") +
        (result.tooLong ? " 글자 수가 넘는 칸이 있어 줄여야 저장됩니다." : "")
    );
  };

  if (!allowed) {
    return (
      <div className={style.settings_container}>
        <p className={style.alter_empty}>Alter 스킬은 선생님과 학교 관리자만 만들 수 있습니다.</p>
      </div>
    );
  }

  if (!seasonId) {
    return (
      <div className={style.settings_container}>
        <p className={style.alter_empty}>위에서 학기를 고르면 그 학교의 스킬을 볼 수 있습니다.</p>
      </div>
    );
  }

  const toolLabel = (name: string) => tools.find((tool) => tool.name === name)?.label || name;

  return (
    <div className={style.settings_container}>
      <p className={style.alter_intro}>
        자주 하는 일을 절차로 적어 두면 Alter 입력창 위 「내 스킬」에서 골라 실행합니다. 스킬은
        고른 읽기 도구만 쓰고, 저장·제출은 하지 않습니다. 공유한 스킬은 이 학교 선생님이 함께
        쓰고, 학교 관리자가 학교 공식 스킬로 올릴 수 있습니다. 연락처는 적지 마세요.
      </p>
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
        <div className={style.container_subtitle}>{editing ? "스킬 고치기" : "새 스킬"}</div>
        <label className={style.routine_label}>
          이름
          <input
            value={form.name}
            maxLength={limits.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="주간 정리"
          />
        </label>
        <label className={style.routine_label}>
          쓰는 때 (선택)
          <input
            value={form.when}
            maxLength={limits.when}
            onChange={(e) => setForm({ ...form, when: e.target.value })}
            placeholder="금요일 오후, 다음 주 준비할 때"
          />
        </label>
        <label className={style.routine_label}>
          절차
          <textarea
            aria-describedby="skill-prompt-count"
            value={form.prompt}
            maxLength={limits.prompt}
            onChange={(e) => setForm({ ...form, prompt: e.target.value })}
            placeholder={"1. 이번 주 할 일을 본다.\n2. 학교 일정을 본다.\n3. 날짜순으로 정리한다."}
            rows={6}
          />
        </label>
        <p id="skill-prompt-count" className={style.routine_help}>
          {form.prompt.length}/{limits.prompt}자
        </p>
        <div className={style.routine_label}>
          <span id="skill-tools-label">
            쓸 도구 ({form.tools.length}/{limits.tools})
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
                {tool.label}
              </label>
            ))}
          </div>
        </div>
        {!editing ? (
          <label className={style.routine_label}>
            공개 범위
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
        <div className={style.routine_actions}>
          <button type="button" className={style.btn_primary} onClick={save} disabled={busy}>
            저장
          </button>
          {editing ? (
            <button type="button" onClick={reset}>
              취소
            </button>
          ) : (
            <button
              type="button"
              onClick={() => importInput.current?.click()}
              disabled={busy || tools.length === 0}
            >
              파일에서 가져오기
            </button>
          )}
          <input
            ref={importInput}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="스킬 파일"
            onChange={(e) => void importSkill(e)}
          />
        </div>
        <p className={style.routine_help}>스킬은 한 사람당 {limits.perUser}개까지 만들 수 있습니다.</p>
      </div>

      <div className={style.alter_list_head}>
        <span className={style.alter_list_title}>스킬 목록</span>
        <span className={style.alter_count}>{skills.length}</span>
      </div>
      {skills.length === 0 ? <p className={style.alter_empty}>아직 스킬이 없습니다.</p> : null}
      <ul className={style.memory_list} aria-label="Alter 스킬">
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
              <p className={style.alter_meta}>{skill.mine ? "내가 만듦" : skill.ownerName}</p>
            ) : null}
            {skill.tools.length ? (
              <ul className={style.alter_chips} aria-label={`${skill.name} 도구`}>
                {skill.tools.map((name) => (
                  <li key={name}>{toolLabel(name)}</li>
                ))}
              </ul>
            ) : null}
            {skill.warnings?.length ? (
              <div className={style.routine_notice} role="note" aria-label={`${skill.name} 확인해 볼 말`}>
                <strong>확인해 볼 말</strong>
                <ul>
                  {skill.warnings.map((warning) => (
                    <li key={warning.code}>
                      {warning.label}: 「{warning.excerpt}」
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {skill.canEdit && skill.versions?.length ? (
              <details className={style.alter_meta}>
                <summary>이전 판 {skill.versions.length}개</summary>
                <ul aria-label={`${skill.name} 이전 판`}>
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
                          <summary>절차 비교</summary>
                          <pre aria-label="절차 비교">
                            {skillLineDiff(version.prompt, skill.prompt)
                              .map(
                                (line) =>
                                  `${line.kind === "old" ? "− 이 판" : line.kind === "now" ? "+ 지금" : "  같음"} │ ${line.text}`
                              )
                              .join("\n")}
                          </pre>
                        </details>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => revert(skill, version)}
                        disabled={busy}
                        aria-label={`이 판으로 되돌리기: ${skillVersionTitle(version)}`}
                      >
                        이 판으로 되돌리기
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
                    aria-label={`고치기: ${skill.name}`}
                  >
                    고치기
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSkill(skill)}
                    aria-label={`내보내기: ${skill.name}`}
                  >
                    내보내기
                  </button>
                  <button
                    type="button"
                    className={style.btn_danger}
                    onClick={() => remove(skill)}
                    disabled={busy}
                    aria-label={`지우기: ${skill.name}`}
                  >
                    지우기
                  </button>
                </>
              ) : null}
              {skill.canPromote ? (
                <button
                  type="button"
                  onClick={() => promote(skill)}
                  disabled={busy}
                  aria-label={`학교 공식으로 올리기: ${skill.name}`}
                >
                  학교 공식으로 올리기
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

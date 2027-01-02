/**
 * Alter 기억: 사용자가 직접 적거나 대화에서 확인 카드로 저장한 선호와 맥락.
 * 본인 것만 보고 고치고 지운다.
 */

import { messageFromResponseOrError } from "hooks/_message";
import i18n from "i18n";
import { useEffect, useState } from "react";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import style from "style/pages/settings/settings.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import {
  AlterMemory,
  memoryExpiryLabel,
  memoryKindLabel,
  MemoryKind,
  memorySourceLabel,
} from "./memorySettingsModel";
import SchoolMemorySection from "./SchoolMemorySection";
import useDraftSwitch from "hooks/useDraftSwitch";
import FormCardHead from "./FormCardHead";

const errorMessage = messageFromResponseOrError;

const MAX_CONTENT = 500;

const MemorySettings = () => {
  const { currentRegistration, currentSchool } = useAuth();
  const { AlterMemoryAPI } = useAPIv2();
  const [rows, setRows] = useState<AlterMemory[]>([]);
  /** 목록을 한 번이라도 읽었는가. 읽지 못한 것을 「0개」로 보이지 않는다(#2636) */
  const [loaded, setLoaded] = useState(false);
  const [limit, setLimit] = useState(50);
  const [content, setContent] = useState("");
  const [kind, setKind] = useState<MemoryKind>("context");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const isStudent = currentRegistration?.role === "student";

  const load = async () => {
    const data = await AlterMemoryAPI.RAlterMemories();
    setRows(data.memories || []);
    if (data.limits?.perUser) setLimit(data.limits.perUser);
    setLoaded(true);
  };

  useEffect(() => {
    let cancelled = false;
    AlterMemoryAPI.RAlterMemories()
      .then((data) => {
        if (cancelled) return;
        setRows(data.memories || []);
        if (data.limits?.perUser) setLimit(data.limits.perUser);
        setLoaded(true);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, i18n.t("settings:memory.loadFailed")));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Alter 확인 카드로 기억을 저장하면 다시 읽는다(#878).
  useEffect(
    () => onAlterRefresh("memory", () => void load().catch(() => setError(i18n.t("settings:act.reloadFailed")))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const retry = () => {
    setError("");
    load().catch((err) => setError(errorMessage(err, i18n.t("settings:memory.loadFailed"))));
  };

  const draft = useDraftSwitch({ content, kind }); // 쓰던 기억을 묻지 않고 버리지 않는다(#2650)
  const reset = () => {
    setEditing(null);
    setContent("");
    setKind("context");
    draft.settle({ content: "", kind: "context" });
  };

  // 저장은 됐는데 목록을 다시 못 읽은 경우를 저장 실패로 보이지 않게 나눈다(다시 눌러 중복 저장되는 것을 막는다).
  const run = async (action: () => Promise<unknown>, done: string, fallback: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err, fallback));
      setBusy(false);
      return;
    }
    setNotice(done);
    try {
      await load();
    } catch {
      setError(i18n.t("settings:act.reloadFailed"));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(
      async () => {
        if (editing) {
          await AlterMemoryAPI.UAlterMemory({ params: { id: editing }, data: { content, kind } });
        } else {
          await AlterMemoryAPI.CAlterMemory({ data: { content, kind } });
        }
        reset();
      },
      editing ? i18n.t("settings:memory.updated") : i18n.t("settings:memory.saved"),
      i18n.t("settings:act.saveFailed")
    );

  const remove = (row: AlterMemory) => {
    if (!window.confirm(i18n.t("settings:memory.confirmErase"))) return;
    void run(
      async () => {
        await AlterMemoryAPI.DAlterMemory({ params: { id: row._id } });
        if (editing === row._id) reset();
      },
      i18n.t("settings:memory.erased"),
      i18n.t("settings:act.eraseFailed")
    );
  };

  const removeAll = () => {
    if (!window.confirm(i18n.t("settings:memory.confirmEraseAll"))) return;
    void run(
      async () => {
        await AlterMemoryAPI.DAlterMemories();
        reset();
      },
      i18n.t("settings:memory.erasedAll"),
      i18n.t("settings:act.eraseFailed")
    );
  };

  const startEdit = (row: AlterMemory) => {
    if (!draft.canReplace()) return;
    setEditing(row._id);
    setContent(row.content);
    setKind(row.kind);
    draft.settle({ content: row.content, kind: row.kind });
  };

  if (isStudent) {
    return (
      <div className={style.settings_container}>
        <p className={style.alter_empty}>{i18n.t("settings:memory.teachersOnly")}</p>
      </div>
    );
  }

  const full = rows.length >= limit && !editing;

  return (
    <div className={style.settings_container}>
      <p className={style.alter_intro}>
        {i18n.t("settings:memory.intro", { limit })}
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
        <FormCardHead title={editing ? i18n.t("settings:memory.editTitle") : i18n.t("settings:memory.newTitle")}>
          <button
            type="button"
            className={style.btn_primary}
            onClick={() => void save()}
            disabled={busy || !content.trim() || full}
          >
            {i18n.t("settings:act.save")}
          </button>
          {editing ? (
            <button type="button" onClick={reset}>
              {i18n.t("settings:act.cancel")}
            </button>
          ) : null}
        </FormCardHead>
        <label className={style.routine_label}>
          {i18n.t("settings:memory.kindLabel")}
          <select value={kind} onChange={(e) => setKind(e.target.value as MemoryKind)}>
            <option value="preference">{memoryKindLabel("preference")}</option>
            <option value="context">{memoryKindLabel("context")}</option>
          </select>
        </label>
        <label className={style.routine_label}>
          {i18n.t("settings:memory.content")}
          <textarea
            aria-describedby="memory-count"
            value={content}
            maxLength={MAX_CONTENT}
            onChange={(e) => setContent(e.target.value)}
            placeholder={i18n.t(`settings:memory.placeholderOf.${kind}`)}
            rows={3}
          />
        </label>
        <p id="memory-count" className={style.routine_help}>
          {i18n.t("settings:memory.count", { len: content.length, max: MAX_CONTENT, n: loaded ? rows.length : "-", limit })}
        </p>
      </div>

      <div className={style.alter_list_head}>
        <span className={style.alter_list_title}>{i18n.t("settings:memory.saved_list")}</span>
        <span className={style.alter_count}>
          {loaded ? rows.length : "-"}/{limit}
        </span>
        {!loaded && error ? (
          <button type="button" className={style.btn_text} onClick={retry}>
            {i18n.t("common:template.retry")}
          </button>
        ) : null}
        {rows.length > 0 ? (
          <button
            type="button"
            className={`${style.btn_text} ${style.btn_danger}`}
            onClick={removeAll}
            disabled={busy}
          >
            {i18n.t("settings:memory.eraseAll")}
          </button>
        ) : null}
      </div>
      {loaded && rows.length === 0 ? <p className={style.alter_empty}>{i18n.t("settings:memory.empty")}</p> : null}
      <ul className={style.memory_list} aria-label={i18n.t("settings:memory.saved_list")}>
        {rows.map((row) => (
          <li
            key={row._id}
            className={`${style.routine_card} ${style.alter_item} ${
              editing === row._id ? style.alter_item_editing : ""
            }`}
          >
            <div className={style.alter_item_head}>
              <span className={style.alter_badge}>{memoryKindLabel(row.kind)}</span>
              <span className={style.alter_meta}>
                {[memorySourceLabel(row.source), memoryExpiryLabel(row.expiresAt)].filter(Boolean).join(" · ")}
              </span>
            </div>
            <p className={style.alter_item_body}>{row.content}</p>
            <div className={style.routine_actions}>
              <button
                type="button"
                onClick={() => startEdit(row)}
                disabled={busy}
                aria-label={i18n.t("settings:act.fixAria", { name: row.content })}
              >
                {i18n.t("settings:act.fix")}
              </button>
              <button
                type="button"
                className={style.btn_danger}
                onClick={() => remove(row)}
                disabled={busy}
                aria-label={i18n.t("settings:act.eraseAria", { name: row.content })}
              >
                {i18n.t("settings:act.erase")}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <SchoolMemorySection schoolId={currentSchool?.school} schoolName={currentSchool?.schoolName} />
    </div>
  );
};

export default MemorySettings;

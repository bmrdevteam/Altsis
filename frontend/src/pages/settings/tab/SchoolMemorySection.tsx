/**
 * 학교 맥락(#878): 학교 관리자가 적고, 이 학교 사용자 모두의 Alter가 참고한다.
 * 관리자가 아니면 읽기만 한다. 학생 이름, 상담·생활지도, 연락처는 서버가 막는다.
 */
import i18n from "i18n";
import FormCardHead from "./FormCardHead";
import { useEffect, useState } from "react";
import useDraftSwitch from "hooks/useDraftSwitch";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import style from "style/pages/settings/settings.module.scss";
import { memoryExpiryLabel } from "./memorySettingsModel";
import {
  createSchoolMemory,
  deleteSchoolMemory,
  listSchoolMemories,
  TSchoolMemory,
  updateSchoolMemory,
} from "./schoolMemoryApi";

const MAX_CONTENT = 500;

const SchoolMemorySection = ({ schoolId, schoolName }: { schoolId?: string; schoolName?: string }) => {
  const [rows, setRows] = useState<TSchoolMemory[]>([]);
  /** 목록을 읽었는가. 읽지 못한 것을 「0개」로 보이지 않는다(#2636) */
  const [loaded, setLoaded] = useState(false);
  const [canWrite, setCanWrite] = useState(false);
  const [limit, setLimit] = useState(30);
  const [content, setContent] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const draft = useDraftSwitch(content); // 쓰던 글을 묻지 않고 버리지 않는다(#2650)
  /** 쓰는 칸을 이 값으로 연다. id가 없으면 새로 쓰기. */
  const open = (id: string | null, text: string) => {
    setEditing(id);
    setContent(text);
    draft.settle(text);
  };

  const load = async () => {
    if (!schoolId) return;
    const data = await listSchoolMemories(schoolId);
    setRows(data.memories);
    setCanWrite(data.canWrite);
    setLimit(data.limit);
    setLoaded(true);
  };

  useEffect(() => {
    setRows([]);
    setLoaded(false);
    setError("");
    load().catch((err) => setError(err?.message || i18n.t("settings:schoolMemory.loadFailed")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId]);

  // Alter 확인 카드로 학교 맥락을 저장하면 다시 읽는다(#878).
  useEffect(
    () => onAlterRefresh("memory", () => void load().catch((err) => setError(err?.message || i18n.t("settings:schoolMemory.loadFailed")))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schoolId]
  );

  if (!schoolId || (!canWrite && rows.length === 0 && !error)) return null;

  const run = async (action: () => Promise<unknown>, closes = true) => {
    setBusy(true);
    setError("");
    try {
      await action();
      if (closes) open(null, "");
      await load();
    } catch (err: any) {
      setError(err?.message || i18n.t("settings:schoolMemory.failed"));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(() => (editing ? updateSchoolMemory(schoolId, editing, content) : createSchoolMemory(schoolId, content)));

  const remove = (row: TSchoolMemory) => {
    if (!window.confirm(i18n.t("settings:schoolMemory.confirmErase"))) return;
    void run(() => deleteSchoolMemory(schoolId, row._id), editing === row._id);
  };

  const title = editing ? i18n.t("settings:schoolMemory.editTitle") : i18n.t("settings:schoolMemory.newTitle");

  return (
    <section aria-label={i18n.t("settings:schoolMemory.title")}>
      <div className={style.alter_list_head}>
        <span className={style.alter_list_title}>{i18n.t("settings:schoolMemory.title")}{schoolName ? ` · ${schoolName}` : ""}</span>
        <span className={style.alter_count}>
          {loaded ? rows.length : "-"}/{limit}
        </span>
      </div>
      <p className={style.routine_help}>
        {i18n.t("settings:schoolMemory.help")}
      </p>
      {error ? (
        <p className={style.routine_error} role="alert">
          {error}
        </p>
      ) : null}
      {canWrite ? (
        <div className={style.routine_card}>
          <FormCardHead title={title}>
            <button
              type="button"
              className={style.btn_primary}
              onClick={() => void save()}
              disabled={busy || !content.trim() || (!editing && rows.length >= limit)}
            >
              {i18n.t("settings:act.save")}
            </button>
            {editing ? (
              <button type="button" onClick={() => open(null, "")}>
                {i18n.t("settings:act.cancel")}
              </button>
            ) : null}
          </FormCardHead>
          <label className={style.routine_label}>
            <textarea
              aria-label={title}
              value={content}
              maxLength={MAX_CONTENT}
              onChange={(e) => setContent(e.target.value)}
              placeholder={i18n.t("settings:schoolMemory.placeholder")}
              rows={2}
            />
          </label>
        </div>
      ) : null}
      <ul className={style.memory_list} aria-label={i18n.t("settings:schoolMemory.listAria")}>
        {rows.map((row) => (
          <li key={row._id} className={`${style.routine_card} ${style.alter_item}`}>
            <div className={style.alter_item_head}>
              <span className={style.alter_badge}>{i18n.t("settings:schoolMemory.badge")}</span>
              <span className={style.alter_meta}>{memoryExpiryLabel(row.expiresAt)}</span>
            </div>
            <p className={style.alter_item_body}>{row.content}</p>
            {canWrite ? (
              <div className={style.routine_actions}>
                <button
                  type="button"
                  onClick={() => draft.canReplace() && open(row._id, row.content)}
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
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default SchoolMemorySection;

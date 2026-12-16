/**
 * 학교 맥락(#878): 학교 관리자가 적고, 이 학교 사용자 모두의 Alter가 참고한다.
 * 관리자가 아니면 읽기만 한다. 학생 이름, 상담·생활지도, 연락처는 서버가 막는다.
 */
import { useEffect, useState } from "react";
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
  const [canWrite, setCanWrite] = useState(false);
  const [limit, setLimit] = useState(30);
  const [content, setContent] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!schoolId) return;
    const data = await listSchoolMemories(schoolId);
    setRows(data.memories);
    setCanWrite(data.canWrite);
    setLimit(data.limit);
  };

  useEffect(() => {
    setRows([]);
    setError("");
    load().catch((err) => setError(err?.message || "학교 맥락을 불러오지 못했습니다."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId]);

  // Alter 확인 카드로 학교 맥락을 저장하면 다시 읽는다(#878).
  useEffect(
    () => onAlterRefresh("memory", () => void load().catch((err) => setError(err?.message || "학교 맥락을 불러오지 못했습니다."))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schoolId]
  );

  if (!schoolId || (!canWrite && rows.length === 0 && !error)) return null;

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await action();
      setEditing(null);
      setContent("");
      await load();
    } catch (err: any) {
      setError(err?.message || "처리하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(() => (editing ? updateSchoolMemory(schoolId, editing, content) : createSchoolMemory(schoolId, content)));

  const remove = (row: TSchoolMemory) => {
    if (!window.confirm("이 학교 맥락을 지울까요? 이 학교 모든 사용자의 Alter에서 빠집니다.")) return;
    void run(() => deleteSchoolMemory(schoolId, row._id));
  };

  return (
    <section aria-label="학교 맥락">
      <div className={style.alter_list_head}>
        <span className={style.alter_list_title}>학교 맥락{schoolName ? ` · ${schoolName}` : ""}</span>
        <span className={style.alter_count}>
          {rows.length}/{limit}
        </span>
      </div>
      <p className={style.routine_help}>
        학교 관리자가 적고, 이 학교 사용자 모두의 Alter가 답할 때 참고합니다. 쓰인 답에는 「학교 맥락」 표시가 붙습니다.
      </p>
      {error ? (
        <p className={style.routine_error} role="alert">
          {error}
        </p>
      ) : null}
      {canWrite ? (
        <div className={style.routine_card}>
          <label className={style.routine_label}>
            {editing ? "학교 맥락 고치기" : "새 학교 맥락"}
            <textarea
              value={content}
              maxLength={MAX_CONTENT}
              onChange={(e) => setContent(e.target.value)}
              placeholder="이번 주는 중간고사 기간입니다"
              rows={2}
            />
          </label>
          <div className={style.routine_actions}>
            <button
              type="button"
              className={style.btn_primary}
              onClick={() => void save()}
              disabled={busy || !content.trim() || (!editing && rows.length >= limit)}
            >
              저장
            </button>
            {editing ? (
              <button type="button" onClick={() => (setEditing(null), setContent(""))}>
                취소
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <ul className={style.memory_list} aria-label="학교 맥락 목록">
        {rows.map((row) => (
          <li key={row._id} className={`${style.routine_card} ${style.alter_item}`}>
            <div className={style.alter_item_head}>
              <span className={style.alter_badge}>학교</span>
              <span className={style.alter_meta}>{memoryExpiryLabel(row.expiresAt)}</span>
            </div>
            <p className={style.alter_item_body}>{row.content}</p>
            {canWrite ? (
              <div className={style.routine_actions}>
                <button
                  type="button"
                  onClick={() => (setEditing(row._id), setContent(row.content))}
                  disabled={busy}
                  aria-label={`고치기: ${row.content}`}
                >
                  고치기
                </button>
                <button
                  type="button"
                  className={style.btn_danger}
                  onClick={() => remove(row)}
                  disabled={busy}
                  aria-label={`지우기: ${row.content}`}
                >
                  지우기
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

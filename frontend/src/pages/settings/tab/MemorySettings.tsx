/**
 * Alter 기억: 사용자가 직접 적거나 대화에서 확인 카드로 저장한 선호와 맥락.
 * 본인 것만 보고 고치고 지운다.
 */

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

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

const MAX_CONTENT = 500;

const MemorySettings = () => {
  const { currentRegistration, currentSchool } = useAuth();
  const { AlterMemoryAPI } = useAPIv2();
  const [rows, setRows] = useState<AlterMemory[]>([]);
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
  };

  useEffect(() => {
    let cancelled = false;
    AlterMemoryAPI.RAlterMemories()
      .then((data) => {
        if (cancelled) return;
        setRows(data.memories || []);
        if (data.limits?.perUser) setLimit(data.limits.perUser);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "기억을 불러오지 못했습니다."));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Alter 확인 카드로 기억을 저장하면 다시 읽는다(#878).
  useEffect(
    () => onAlterRefresh("memory", () => void load().catch(() => setError("목록을 새로 불러오지 못했습니다. 화면을 새로 고쳐 주세요."))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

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
      setError("목록을 새로 불러오지 못했습니다. 화면을 새로 고쳐 주세요.");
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
      editing ? "기억을 고쳤습니다." : "기억을 저장했습니다.",
      "저장하지 못했습니다."
    );

  const remove = (row: AlterMemory) => {
    if (!window.confirm("이 기억을 지울까요?")) return;
    void run(
      async () => {
        await AlterMemoryAPI.DAlterMemory({ params: { id: row._id } });
        if (editing === row._id) reset();
      },
      "기억을 지웠습니다.",
      "지우지 못했습니다."
    );
  };

  const removeAll = () => {
    if (!window.confirm("기억을 모두 지울까요? 되돌릴 수 없습니다.")) return;
    void run(
      async () => {
        await AlterMemoryAPI.DAlterMemories();
        reset();
      },
      "기억을 모두 지웠습니다.",
      "지우지 못했습니다."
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
        <p className={style.alter_empty}>Alter 기억은 선생님만 사용할 수 있습니다.</p>
      </div>
    );
  }

  const full = rows.length >= limit && !editing;

  return (
    <div className={style.settings_container}>
      <p className={style.alter_intro}>
        Alter가 답할 때 참고할 선호(예: 답은 표로)와 맥락(예: 2학년 국어 담당)입니다. 여기서
        직접 적거나, 대화에서 &quot;기억해 줘&quot;라고 한 뒤 확인 카드를 눌러 저장합니다. 본인만
        볼 수 있고 {limit}개까지입니다. 학생 이름, 상담·생활지도 내용, 연락처는 저장하지
        않습니다. 다음 학년도가 끝나면 자동으로 지워집니다.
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
        <div className={style.container_subtitle}>{editing ? "기억 고치기" : "새 기억"}</div>
        <label className={style.routine_label}>
          종류
          <select value={kind} onChange={(e) => setKind(e.target.value as MemoryKind)}>
            <option value="preference">{memoryKindLabel("preference")}</option>
            <option value="context">{memoryKindLabel("context")}</option>
          </select>
        </label>
        <label className={style.routine_label}>
          내용
          <textarea
            aria-describedby="memory-count"
            value={content}
            maxLength={MAX_CONTENT}
            onChange={(e) => setContent(e.target.value)}
            placeholder="답은 세 줄 안으로 정리해 줘"
            rows={3}
          />
        </label>
        <p id="memory-count" className={style.routine_help}>
          {content.length}/{MAX_CONTENT}자 · {rows.length}/{limit}개
        </p>
        <div className={style.routine_actions}>
          <button
            type="button"
            className={style.btn_primary}
            onClick={() => void save()}
            disabled={busy || !content.trim() || full}
          >
            저장
          </button>
          {editing ? (
            <button type="button" onClick={reset}>
              취소
            </button>
          ) : null}
        </div>
      </div>

      <div className={style.alter_list_head}>
        <span className={style.alter_list_title}>저장된 기억</span>
        <span className={style.alter_count}>
          {rows.length}/{limit}
        </span>
        {rows.length > 0 ? (
          <button
            type="button"
            className={`${style.btn_text} ${style.btn_danger}`}
            onClick={removeAll}
            disabled={busy}
          >
            모두 지우기
          </button>
        ) : null}
      </div>
      {rows.length === 0 ? <p className={style.alter_empty}>저장된 기억이 없습니다.</p> : null}
      <ul className={style.memory_list} aria-label="저장된 기억">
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
          </li>
        ))}
      </ul>
      <SchoolMemorySection schoolId={currentSchool?.school} schoolName={currentSchool?.schoolName} />
    </div>
  );
};

export default MemorySettings;

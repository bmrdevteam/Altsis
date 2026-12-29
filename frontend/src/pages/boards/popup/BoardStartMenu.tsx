/**
 * @file 보드 목록의 「보드 생성」 단추와 메뉴(#2822): 새로 만들기 · 템플릿 · 파일(JSON)로 만들기.
 * 파일은 이름을 정한 뒤 만든다. 이름이 이 학교의 보드와 겹치면 서버가 겹치지 않게 붙인다.
 * 활동은 비공개로, 문서는 초안으로 들어간다. 틀린 파일은 서버가 거절한다.
 */
import { FormEvent, lazy, Suspense, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import DriveMenu from "components/drive/DriveMenu";
import TemplateDialog from "components/template/page/TemplateDialog";
import { useStartEntries } from "components/template/StartMenu";
import { readJsonFile } from "components/template/templateFiles";
import style from "components/template/template.module.scss";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import BoardCreatePopup from "./BoardCreate";

const TemplatePage = lazy(() => import("components/template/page/TemplatePage"));

/** 서버가 받는 이름 길이 */
const NAME_MAX = 120;

type Props = {
  schoolId?: string;
  /** AI 대화 칸을 쓸 수 있는지 볼 학기 */
  seasonId?: string;
  className: string;
  /** 보드가 생겼다 */
  onCreated: () => void;
};

const BoardStartMenu = ({ schoolId, seasonId, className, onCreated }: Props) => {
  const { t } = useTranslation(["boards", "common"]);
  const { CBoardFromFile } = useTemplateAPI();
  const [open, setOpen] = useState<"new" | "template" | null>(null);
  /** 읽은 파일과 만들 이름 */
  const [pending, setPending] = useState<{ file: unknown; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const entries = useStartEntries({
    onNew: () => setOpen("new"),
    onTemplate: () => setOpen("template"),
    onFile: schoolId ? () => fileInput.current?.click() : undefined,
  });

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const read: any = await readJsonFile(file);
      setPending({ file: read, name: String(read?.title || "").slice(0, NAME_MAX) });
    } catch {
      alert(t("common:template.board.wrongFile"));
    }
  };
  const create = async (event: FormEvent) => {
    event.preventDefault();
    const name = pending?.name.trim();
    if (!pending || !name || !schoolId || busy) return;
    setBusy(true);
    try {
      await CBoardFromFile({ data: { school: schoolId, file: pending.file, name, ...(seasonId ? { season: seasonId } : {}) } });
      setPending(null);
      alert(t("boards:create.created"));
      onCreated();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DriveMenu entries={entries} className={className} label={t("boards:list.create")}>
        <Svg type="plus" width="18px" height="18px" />
      </DriveMenu>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label={t("boards:activity.createFromFile")}
        onChange={(event) => {
          pickFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {open === "new" && <BoardCreatePopup setState={() => setOpen(null)} onSuccess={onCreated} />}
      {open === "template" && (
        <Suspense fallback={null}>
          <TemplatePage tab="board" onApplied={({ kind }) => kind === "board" && onCreated()} onClose={() => setOpen(null)} />
        </Suspense>
      )}
      {pending && (
        <TemplateDialog
          title={t("boards:create.title")}
          busy={busy}
          onClose={() => setPending(null)}
          onSubmit={create}
          actions={
            <button type="submit" className={style.primaryBtn} disabled={busy || !pending.name.trim()}>
              {t(busy ? "boards:create.creating" : "boards:create.create")}
            </button>
          }
        >
          <label className={style.fieldLabel} htmlFor="board-start-name">
            {t("boards:manage.name")}
          </label>
          <input
            id="board-start-name"
            className={style.search}
            value={pending.name}
            maxLength={NAME_MAX}
            autoFocus
            onChange={(event) => setPending({ ...pending, name: event.target.value })}
          />
        </TemplateDialog>
      )}
    </>
  );
};

export default BoardStartMenu;

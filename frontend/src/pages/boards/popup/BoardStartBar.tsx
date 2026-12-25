/**
 * @file 보드 만들기 창 위쪽의 시작 단추들(#2822): 「템플릿」(보드 템플릿을 골라 새 보드 만들기) · 「올리기」(보드 파일로 새 보드 만들기).
 * 둘 다 이름을 정한 뒤 만든다. 이름이 이 학교의 보드와 겹치면 서버가 겹치지 않게 붙인다.
 * 활동은 비공개로, 문서는 초안으로 들어간다. 틀린 파일은 서버가 거절한다.
 */
import { FormEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import TemplatePicker from "components/template/TemplatePicker";
import {
  boardTemplateRows,
  renderBoardTemplate,
} from "components/template/boardTemplates";
import { readJsonFile } from "components/template/templateFiles";
import style from "components/template/template.module.scss";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TBoard } from "types/board";
import { TTemplate, TTemplateKind } from "types/template";

const PICKER_KINDS: readonly TTemplateKind[] = ["board"];
/** 서버가 받는 이름 길이 */
const NAME_MAX = 120;

/** 이름을 정하기를 기다리는 것: 고른 템플릿, 또는 읽은 파일 */
type TPending = { template?: TTemplate; file?: unknown; name: string };

type Props = {
  schoolId: string;
  /** AI 대화 칸을 쓸 수 있는지 볼 학기 */
  seasonId?: string;
  disabled?: boolean;
  onCreated: (board: TBoard) => void;
};

const BoardStartBar = ({ schoolId, seasonId, disabled, onCreated }: Props) => {
  const { t } = useTranslation(["boards", "common"]);
  const TemplateAPI = useTemplateAPI();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pending, setPending] = useState<TPending | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const read: any = await readJsonFile(file);
      setPending({
        file: read,
        name: String(read?.title || "").slice(0, NAME_MAX),
      });
    } catch {
      alert(t("common:template.board.wrongFile"));
    }
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const name = pending?.name.trim();
    if (!pending || !name || busy) return;
    setBusy(true);
    try {
      const season = seasonId ? { season: seasonId } : {};
      const { board } = pending.template
        ? await TemplateAPI.CApplyTemplate({
            params: { _id: pending.template._id },
            data: { school: schoolId, title: name, ...season },
          })
        : await TemplateAPI.CBoardFromFile({
            data: { school: schoolId, file: pending.file, name, ...season },
          });
      if (board) onCreated(board);
    } catch (err) {
      ALERT_ERROR(err);
      setBusy(false);
    }
  };

  return (
    <>
      <div className={style.startBar}>
        <button
          type="button"
          className={style.outlineBtn}
          disabled={disabled}
          onClick={() => setPickerOpen(true)}
        >
          {t("boards:activity.createFromTemplate")}
        </button>
        <button
          type="button"
          className={style.outlineBtn}
          disabled={disabled}
          onClick={() => fileInput.current?.click()}
        >
          {t("common:template.upload")}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label={t("common:template.upload")}
          onChange={(e) => {
            pickFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {pickerOpen && (
        <TemplatePicker
          kinds={PICKER_KINDS}
          previewRows={boardTemplateRows}
          renderPreview={renderBoardTemplate}
          onApply={async (template) =>
            setPending({ template, name: template.title.slice(0, NAME_MAX) })
          }
          onClose={() => setPickerOpen(false)}
        />
      )}
      {pending && (
        <Popup
          title={t("boards:create.title")}
          setState={(shown: boolean) => {
            if (!shown && !busy) setPending(null);
          }}
          closeBtn={!busy}
          style={{ maxWidth: "420px", width: "100%" }}
        >
          <form className={style.saveForm} onSubmit={create}>
            <div className={style.saveBar}>
              <button
                type="submit"
                className={style.primaryBtn}
                disabled={busy || !pending.name.trim()}
              >
                {busy ? t("boards:create.creating") : t("boards:create.create")}
              </button>
            </div>
            <label className={style.fieldLabel} htmlFor="board-start-name">
              {t("boards:manage.name")}
            </label>
            <input
              id="board-start-name"
              className={style.search}
              value={pending.name}
              maxLength={NAME_MAX}
              autoFocus
              onChange={(e) => setPending({ ...pending, name: e.target.value })}
            />
          </form>
        </Popup>
      )}
    </>
  );
};

export default BoardStartBar;

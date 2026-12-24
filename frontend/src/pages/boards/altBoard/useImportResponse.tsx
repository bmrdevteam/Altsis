/**
 * 작성 화면의 「불러오기」(#2386): 다른 양식에 낸 내 응답을 고르거나, 다른 학원에서 내보낸 응답 파일을 올려,
 * 이름과 종류가 같은 빈 칸을 채운다. 칸 맞추기 규칙은 importResponse.ts, 파일 모양은 responseFile.ts에 있다.
 * AltFormRenderer가 큰 파일이라 단추와 고르기 창을 여기 둔다.
 */
import i18n from "i18n";
import {
  ChangeEvent,
  Dispatch,
  ReactNode,
  SetStateAction,
  useRef,
  useState,
} from "react";
import MaterialList from "components/material/MaterialList";
import Popup from "components/popup/Popup";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TAltForm } from "types/altForm";
import { TMaterial } from "types/material";
import { ImportField, mapImportedResponse } from "./importResponse";
import {
  RESPONSE_FILE_EXTENSION,
  RESPONSE_FILE_MAX_BYTES,
  parseResponseFile,
} from "./responseFile";
import boardStyle from "./altBoard.module.scss";
import style from "./importResponse.module.scss";

type FormData = Record<string, any>;

export const useImportResponse = (
  form: TAltForm | null | undefined,
  data: FormData,
  setData: Dispatch<SetStateAction<FormData>>,
  setDirty: (dirty: boolean) => void,
): {
  /** 넓은 화면의 작업 레일에 넣을 단추 */
  action: {
    key: string;
    icon: string;
    label: string;
    shortLabel: string;
    onClick: () => void;
  };
  /** 레일이 없는 좁은 화면에서 제목 카드에 둘 단추(show일 때만) */
  button: (show: boolean) => ReactNode;
  /** 고르기 창. 카드 밖에 그려 카드의 겹침 순서에 갇히지 않게 한다. */
  popup: ReactNode;
} => {
  const { AltFormAPI, AltSheetRowAPI } = useAPIv2();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  /**
   * 맞는 칸을 채우고 창을 닫는다. 빈 칸은 바로 채우고, 이미 쓴 칸은 바꿀지 묻는다.
   * 넣을 것이 없으면 왜 없는지(같은 칸이 없음 / 내용이 없거나 이미 같음) 알리고 창을 그대로 둔다.
   */
  const fill = (
    sourceFields: ImportField[],
    sourceData: Record<string, unknown> | null | undefined,
  ) => {
    if (!form) return;
    const {
      data: empty,
      conflicts,
      matched,
    } = mapImportedResponse({
      sourceFields,
      sourceData,
      targetFields: form.fields,
      currentData: data,
    });
    if (matched === 0) {
      window.alert(i18n.t("forms:importResponse.noMatch"));
      return;
    }
    const conflictCount = Object.keys(conflicts).length;
    if (Object.keys(empty).length === 0 && conflictCount === 0) {
      window.alert(i18n.t("forms:importResponse.nothing"));
      return;
    }
    const replace =
      conflictCount > 0 &&
      window.confirm(i18n.t(conflictCount === 1 ? "forms:importResponse.overwriteConfirmOne" : "forms:importResponse.overwriteConfirmMany", { n: conflictCount }));
    const filled = { ...empty, ...(replace ? conflicts : {}) };
    if (Object.keys(filled).length === 0) return;
    setData((current) => ({ ...current, ...filled }));
    setDirty(true);
    setIsOpen(false);
  };

  const pick = async (item: TMaterial) => {
    const { rowId, formId } = item.source;
    if (!form || !rowId || !formId || isLoading) return;
    setIsLoading(true);
    try {
      const [{ row }, { form: sourceForm }] = await Promise.all([
        AltSheetRowAPI.RAltSheetRow({ params: { _id: rowId } }),
        AltFormAPI.RAltForm({ params: { _id: formId } }),
      ]);
      fill(sourceForm.fields, row?.data);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsLoading(false);
    }
  };

  /** 다른 학원에서 내보낸 응답 파일. 남이 만든 파일일 수 있어 모양을 확인한 것만 쓴다. */
  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const parsed =
      file.size <= RESPONSE_FILE_MAX_BYTES
        ? parseResponseFile(await file.text())
        : null;
    if (!parsed) {
      window.alert(i18n.t("forms:importResponse.badFile"));
      return;
    }
    fill(parsed.fields, parsed.data);
  };

  const LABEL = i18n.t("forms:importResponse.label");
  const open = () => setIsOpen(true);

  return {
    action: {
      key: "import",
      icon: "move_to_inbox",
      label: LABEL,
      shortLabel: i18n.t("forms:importResponse.short"),
      onClick: open,
    },
    button: (show) =>
      show ? (
        <div
          className={`${style.row} ${boardStyle.noPrint} ${boardStyle.hideWhenRail}`}
        >
          <button
            type="button"
            className={boardStyle.reviewReuseBtn}
            title={LABEL}
            onClick={open}
          >
            {i18n.t("forms:importResponse.short")}
          </button>
        </div>
      ) : null,
    popup:
      isOpen && form ? (
        <Popup
          setState={() => setIsOpen(false)}
          closeBtn
          title={i18n.t("forms:importResponse.short")}
          style={{ maxWidth: "640px", width: "100%", height: "560px" }}
        >
          <div className={style.fileRow}>
            <button
              type="button"
              className={boardStyle.reviewReuseBtn}
              onClick={() => fileInputRef.current?.click()}
            >
              {i18n.t("forms:importResponse.fromFile")}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={`${RESPONSE_FILE_EXTENSION},application/json`}
              aria-label={i18n.t("forms:importResponse.fileAria")}
              hidden
              onChange={readFile}
            />
          </div>
          <MaterialList
            home={{ scope: "board", boardId: form.board }}
            onPick={pick}
          />
        </Popup>
      ) : null,
  };
};

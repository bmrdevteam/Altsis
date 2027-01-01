/**
 * 작성 화면의 「불러오기」(#2386): 단추와 창. 창 안에서 내 응답을 찾아 고르고 미리 본 뒤 반영하는 일은
 * ResponsePicker가, 칸 맞추기 규칙은 importResponse.ts가, 파일 모양은 responseFile.ts가 맡는다.
 * AltFormRenderer가 큰 파일이라 단추와 창을 여기 둔다.
 */
import i18n from "i18n";
import { Dispatch, ReactNode, SetStateAction, useState } from "react";
import Popup from "components/popup/Popup";
import { TAltForm } from "types/altForm";
import type { FormIconName } from "./formIcons";
import ResponsePicker from "./ResponsePicker";
import boardStyle from "./altBoard.module.scss";
import style from "./importResponse.module.scss";

type FormData = Record<string, any>;

export const useImportResponse = (
  form: TAltForm | null | undefined,
  data: FormData,
  setData: Dispatch<SetStateAction<FormData>>,
  setDirty: (dirty: boolean) => void,
): {
  /** 넓은 화면의 단추 줄에 넣을 단추 */
  action: {
    key: string;
    icon: FormIconName;
    label: string;
    shortLabel: string;
    onClick: () => void;
    wideOnly: boolean;
  };
  /** 좁은 화면에서 제목 카드에 둘 단추(show일 때만) */
  button: (show: boolean) => ReactNode;
  /** 고르기 창. 카드 밖에 그려 카드의 겹침 순서에 갇히지 않게 한다. */
  popup: ReactNode;
} => {
  const [isOpen, setIsOpen] = useState(false);

  /** 미리보기에서 「반영」을 누르면 그 값을 넣고 창을 닫는다. */
  const apply = (values: Record<string, unknown>) => {
    if (Object.keys(values).length === 0) return;
    setData((current) => ({ ...current, ...values }));
    setDirty(true);
    setIsOpen(false);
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
      wideOnly: true,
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
          contentScroll
          title={i18n.t("forms:importResponse.short")}
          style={{ maxWidth: "640px", width: "100%", height: "560px" }}
        >
          <ResponsePicker form={form} data={data} onApply={apply} />
        </Popup>
      ) : null,
  };
};

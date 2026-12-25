/**
 * @file 고른 템플릿의 실행 단추들(#2786, #2818): 수정(작성자), 내려받기, 삭제(두 번 누르기), 적용.
 * 미리 보기의 위쪽 줄에 놓인다. 하는 일과 그 상태는 useTemplateActions가 든다(고르기 창 TemplatePicker가 부른다).
 * 누가 고치고 지울 수 있는지는 서버가 정해 템플릿에 실어 준다(can). 화면은 그 값대로 단추를 보인다.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TTemplate } from "types/template";
import DownloadButton from "./DownloadButton";
import style from "./template.module.scss";

type TBusy = "apply" | "remove" | null;

type TInput = {
  /** 고른 템플릿. 없으면 아무 일도 하지 않는다 */
  selected: TTemplate | null;
  /** 「적용」을 눌렀을 때. 실패는 던진다 */
  onApply: (template: TTemplate) => Promise<void>;
  /** 「수정」을 눌렀을 때(작성자에게만 보인다) */
  onEdit: (template: TTemplate) => void;
  /** 목록의 한 줄을 바꾸거나(같은 _id) 뺀다(null) */
  replace: (templateId: string, next: TTemplate | null) => void;
  /** 지운 뒤 */
  onRemoved: () => void;
};

export const useTemplateActions = ({
  selected,
  onApply,
  onEdit,
  replace,
  onRemoved,
}: TInput) => {
  const TemplateAPI = useTemplateAPI();
  const [busy, setBusy] = useState<TBusy>(null);
  /** 삭제는 한 번 더 눌러야 한다 */
  const [removeArmed, setRemoveArmed] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  // 다른 템플릿을 고르면 삭제 확인을 푼다
  const selectedId = selected?._id;
  useEffect(() => {
    setRemoveArmed(false);
  }, [selectedId]);

  const edit = () => {
    if (selected && !busy) onEdit(selected);
  };

  const apply = async () => {
    if (!selected || busy) return;
    setBusy("apply");
    try {
      await onApply(selected);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const remove = async () => {
    if (!selected || busy) return;
    if (!removeArmed) {
      setRemoveArmed(true);
      return;
    }
    setBusy("remove");
    try {
      await TemplateAPI.DTemplate({ params: { _id: selected._id } });
      if (!alive.current) return;
      replace(selected._id, null);
      onRemoved();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      if (alive.current) {
        setBusy(null);
        setRemoveArmed(false);
      }
    }
  };

  return { busy, removeArmed, edit, apply, remove };
};

type Props = {
  template: TTemplate;
  actions: ReturnType<typeof useTemplateActions>;
  /** false면 「적용」을 누를 수 없다(본문을 읽는 중이거나 적용할 것이 없을 때) */
  canApply: boolean;
};

const TemplateActions = ({ template, actions, canApply }: Props) => {
  const { t } = useTranslation("common");
  const { busy, removeArmed } = actions;
  return (
    <>
      {template.can?.edit && (
        <button
          type="button"
          className={style.outlineBtn}
          disabled={!!busy}
          onClick={actions.edit}
        >
          {t("template.edit")}
        </button>
      )}
      <DownloadButton templateId={template._id} disabled={!!busy} />
      {template.can?.remove && (
        <button
          type="button"
          className={`${style.textBtn} ${style.dangerBtn}`}
          disabled={!!busy}
          onClick={actions.remove}
        >
          {busy === "remove"
            ? t("template.removing")
            : removeArmed
              ? t("template.removeConfirm")
              : t("template.remove")}
        </button>
      )}
      <button
        type="button"
        className={style.primaryBtn}
        disabled={!!busy || !canApply}
        onClick={actions.apply}
      >
        {busy === "apply" ? t("template.applying") : t("template.apply")}
      </button>
    </>
  );
};

export default TemplateActions;

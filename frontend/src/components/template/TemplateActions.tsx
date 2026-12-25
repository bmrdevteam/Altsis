/**
 * @file 고른 템플릿의 실행 단추들(#2786·#2801): 공개 요청 · 요청 취소, 내려받기, 삭제(두 번 누르기), 적용.
 * 미리 보기의 위쪽 줄에 놓인다. 하는 일과 그 상태는 useTemplateActions가 든다(고르기 창 TemplatePicker가 부른다).
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TTemplate } from "types/template";
import DownloadButton from "./DownloadButton";
import { useNameCheck } from "./NameCheck";
import style from "./template.module.scss";

type TBusy = "apply" | "remove" | "request" | null;

type TInput = {
  /** 고른 템플릿. 없으면 아무 일도 하지 않는다 */
  selected: TTemplate | null;
  /** 「적용」을 눌렀을 때. 실패는 던진다 */
  onApply: (template: TTemplate) => Promise<void>;
  /** 목록의 한 줄을 바꾸거나(같은 _id) 뺀다(null) */
  replace: (templateId: string, next: TTemplate | null) => void;
  /** 지운 뒤 */
  onRemoved: () => void;
};

export const useTemplateActions = ({
  selected,
  onApply,
  replace,
  onRemoved,
}: TInput) => {
  const { currentUser } = useAuth();
  const TemplateAPI = useTemplateAPI();
  const [busy, setBusy] = useState<TBusy>(null);
  /** 삭제는 한 번 더 눌러야 한다 */
  const [removeArmed, setRemoveArmed] = useState(false);
  const nameCheck = useNameCheck();
  const resetNameCheck = nameCheck.reset;
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  // 다른 템플릿을 고르면 이름 검사 결과와 삭제 확인을 푼다
  const selectedId = selected?._id;
  useEffect(() => {
    resetNameCheck();
    setRemoveArmed(false);
  }, [selectedId, resetNameCheck]);

  /** 「전체」 템플릿(#2798·#2801)은 소유자만 지운다(소유자 화면). 여기서는 지울 수 없다 */
  const canRemove = (template: TTemplate) =>
    !!currentUser &&
    template.scope !== "global" &&
    (String(template.createdBy) === String(currentUser._id) ||
      (currentUser.auth === "admin" && template.scope === "school"));
  /** 공개 요청은 「우리 학교」 템플릿을 지울 수 있는 사람이 한다(서버 services/templates.js canRequestPublish) */
  const canRequest = (template: TTemplate) =>
    template.scope === "school" && canRemove(template);

  const togglePublishRequest = async () => {
    if (!selected || busy) return;
    setBusy("request");
    try {
      const done = await nameCheck.send((acceptNameCheck) =>
        TemplateAPI.UTemplatePublishRequest({
          params: { _id: selected._id },
          data: { requested: !selected.publishRequestedAt, acceptNameCheck },
        }),
      );
      // 요청을 거두면 서버 응답에 그 칸이 없다: 칸을 비워 덮어쓴다
      if (done && alive.current)
        replace(selected._id, {
          ...done.template,
          publishRequestedAt: done.template.publishRequestedAt,
        });
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      if (alive.current) setBusy(null);
    }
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

  return {
    busy,
    removeArmed,
    nameCheck,
    canRemove,
    canRequest,
    togglePublishRequest,
    apply,
    remove,
  };
};

type Props = {
  template: TTemplate;
  actions: ReturnType<typeof useTemplateActions>;
  /** false면 「적용」을 누를 수 없다(본문을 읽는 중이거나 적용할 것이 없을 때) */
  canApply: boolean;
};

const TemplateActions = ({ template, actions, canApply }: Props) => {
  const { t } = useTranslation("common");
  const { busy, removeArmed, nameCheck } = actions;
  return (
    <>
      {actions.canRequest(template) && (
        <button
          type="button"
          className={style.outlineBtn}
          disabled={!!busy}
          onClick={actions.togglePublishRequest}
        >
          {nameCheck.found
            ? t("template.nameCheck.proceed")
            : template.publishRequestedAt
              ? t("template.requestCancel")
              : t("template.request")}
        </button>
      )}
      <DownloadButton templateId={template._id} disabled={!!busy} />
      {actions.canRemove(template) && (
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

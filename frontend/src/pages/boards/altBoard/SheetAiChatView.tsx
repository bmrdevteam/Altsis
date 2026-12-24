import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { Ref, useCallback, useEffect, useMemo, useState } from "react";
import style from "./altBoard.module.scss";
import { TAIChatSession } from "types/aiChat";
import { TAltForm, TAltFormField } from "types/altForm";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import Svg from "assets/svg/Svg";
import { NO_PRINT_CLASS } from "utils/printArea";
import { isAiChatFieldType } from "./formAiChat";

type Props = {
  form: TAltForm;
  printRootRef?: Ref<HTMLDivElement>;
  printTitle?: string;
  reloadNonce?: number;
  onOpenSession: (session: TAIChatSession, field: TAltFormField) => void;
  onSessionDeleted?: (sessionId: string) => void;
};

const formatSessionTime = (dateString?: string) => {
  if (!dateString) return "";
  return new Date(dateString).toLocaleString(intlLocale(), {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const fallbackField = (session: TAIChatSession): TAltFormField => ({
  _id: String(session.fieldId || session._id),
  label: i18n.t("forms:fieldType.aiChat"),
  type: "aiChat",
  permission: "respondent",
  visibleToRespondent: true,
  required: false,
  order: 0,
});

const SheetAiChatView = ({
  form,
  printRootRef,
  printTitle,
  reloadNonce = 0,
  onOpenSession,
  onSessionDeleted,
}: Props) => {
  const { AltFormAPI } = useAPIv2();
  const [sessions, setSessions] = useState<TAIChatSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fieldById = useMemo(() => {
    const map = new Map<string, TAltFormField>();
    for (const field of form.fields || []) {
      if (isAiChatFieldType(field.type)) map.set(String(field._id), field);
    }
    return map;
  }, [form.fields]);

  const loadSessions = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    AltFormAPI.RFormAiChatSessions({ params: { _id: form._id } })
      .then(({ sessions: next }) => {
        if (!cancelled) setSessions(next || []);
      })
      .catch((err) => {
        if (!cancelled) ALERT_ERROR(err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs are unstable
  }, [form._id]);

  useEffect(() => {
    return loadSessions();
  }, [loadSessions, reloadNonce]);

  const handleDelete = async (session: TAIChatSession) => {
    if (deletingId) return;
    if (
      !window.confirm(
        i18n.t("forms:sheet.confirm.deleteChat")
      )
    ) {
      return;
    }
    setDeletingId(session._id);
    try {
      await AltFormAPI.DFormAiChatSession({
        params: { _id: form._id, sessionId: session._id },
      });
      setSessions((prev) => prev.filter((item) => item._id !== session._id));
      onSessionDeleted?.(session._id);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return <div className={style.sheetEmpty}>{i18n.t("forms:aiChat.loading")}</div>;
  }

  if (sessions.length === 0) {
    return <div className={style.sheetEmpty}>{i18n.t("forms:chatView.none")}</div>;
  }

  return (
    <div ref={printRootRef}>
      {printTitle ? (
        <div className={style.printTitle}>{printTitle}</div>
      ) : null}
      <div className={style.formCardList}>
        {sessions.map((session) => {
          const field =
            (session.fieldId && fieldById.get(String(session.fieldId))) ||
            fallbackField(session);
          const turns = session.studentMessageCount ?? 0;
          return (
            <div
              key={session._id}
              className={`${style.formCard} ${style.formCardInteractive}`}
              role="button"
              tabIndex={0}
              title={i18n.t("forms:chatView.open")}
              onClick={() => onOpenSession(session, field)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenSession(session, field);
                }
              }}
            >
              <div className={style.formCardMain}>
                <div className={style.formCardTitle}>
                  {session.studentName || i18n.t("forms:aiChat.student")}
                  {session.studentId ? (
                    <span className={style.formCardMeta}>
                      {" "}
                      ({session.studentId})
                    </span>
                  ) : null}
                </div>
                <div className={style.formCardMeta}>
                  <span>{field.label}</span>
                  <span>{i18n.t(turns === 1 ? "forms:aiChat.turnsOne" : "forms:aiChat.turnsMany", { n: turns })}</span>
                  {session.lastMessageAt && (
                    <span>{formatSessionTime(session.lastMessageAt)}</span>
                  )}
                  {session.responseDeleted && (
                    <span
                      className={`${style.formCardBadge} ${style.badgeAiChatDeleted}`}
                    >
                      {i18n.t("forms:chatView.rowDeleted")}
                    </span>
                  )}
                </div>
                {session.lastMessagePreview ? (
                  <p className={style.formCardHint}>
                    {session.lastMessagePreview}
                  </p>
                ) : null}
              </div>
              <div
                className={`${style.formCardRight} ${style.noPrint} ${NO_PRINT_CLASS}`}
              >
                <button
                  type="button"
                  className={`${style.formCardIconBtn} ${style.formCardIconBtnDanger}`}
                  title={i18n.t("forms:sheet.chat.delete")}
                  aria-label={i18n.t("forms:sheet.chat.delete")}
                  disabled={deletingId === session._id}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(session);
                  }}
                >
                  <Svg type="trash" width="18px" height="18px" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SheetAiChatView;

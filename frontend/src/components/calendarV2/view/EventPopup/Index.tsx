import i18n from "i18n";
import { shownEventDescription } from "components/calendarV2/syncedDescription";
import { wallTextWithZone } from "components/calendarV2/calendarTime";
import { alertText } from "components/calendarV2/alertText";
import { repeatText } from "components/calendarV2/repeatText";
import { useState } from "react";
import {
  DateItem,
  EventItem,
  From,
  Type,
  resolveEventColor,
} from "components/calendarV2/calendarData";
import Input from "components/input/Input";
import Popup from "components/popup/Popup";
import Textarea from "components/textarea/Textarea";
import style from "./style.module.scss";
import Divider from "components/divider/Divider";
import Svg from "assets/svg/Svg";
import Button from "components/button/Button";
import { useAuth } from "contexts/authContext";
import { useAppNavigate } from "hooks/useAppNavigate";
import { canManageSchoolCalendar } from "components/calendarV2/calendarAuth";

type Props = {
  setPopupActive: any;
  event: EventItem;
  onDelete?: (eventId: string, occurrence?: string) => void;
  onEdit?: (event: EventItem, applyTo?: "this" | "series") => void;
  readOnly?: boolean;
  customCategoryColors?: Record<string, string>;
};

const getSourceLink = (
  event: EventItem,
  readOnly?: boolean
): { label: string; url: string } | null => {
  if (event.sourceType === "enrollment" && event.sourceId) {
    if (readOnly && event.syllabusId) {
      return {
        label: i18n.t("common:cal.pop.syllabus"),
        url: `/courses/mentoring/${event.syllabusId}`,
      };
    }
    const parts = event.sourceId.split("_");
    const enrollmentId = parts[1];
    return { label: i18n.t("common:cal.pop.enrolled"), url: `/courses/enrolled/${enrollmentId}` };
  }
  if (event.sourceType === "syllabus" && event.sourceId) {
    const parts = event.sourceId.split("_");
    const syllabusId = parts[1];
    return { label: i18n.t("common:cal.pop.mentoring"), url: `/courses/mentoring/${syllabusId}` };
  }
  // Legacy support via `from` field
  if (event.from === "enrollments" && event.id) {
    return { label: i18n.t("common:cal.pop.enrolled"), url: `/courses/enrolled/${event.id}` };
  }
  if (event.from === "mentorings" && event.id) {
    return { label: i18n.t("common:cal.pop.mentoring"), url: `/courses/mentoring/${event.id}` };
  }
  return null;
};

const Description = ({
  event,
  readOnly,
}: {
  event: EventItem;
  readOnly?: boolean;
}) => {
  const navigate = useAppNavigate();
  const sourceLink = getSourceLink(event, readOnly);

  if (event.sourceType === "enrollment" || event.from === "enrollments") {
    return (
      <div className={style.description}>
        {i18n.t("common:cal.pop.isEnrolled")}
        {sourceLink && (
          <div
            className={style.svg}
            onClick={() => navigate(sourceLink.url)}
          >
            <Svg type={"bookOpen"} style={{ width: "12px", height: "12px" }} />
          </div>
        )}
      </div>
    );
  }

  if (event.sourceType === "syllabus" || event.from === "mentorings") {
    return (
      <div className={style.description}>
        {i18n.t("common:cal.pop.isMentoring")}
        {sourceLink && (
          <div
            className={style.svg}
            onClick={() => navigate(sourceLink.url)}
          >
            <Svg type={"bookOpen"} style={{ width: "12px", height: "12px" }} />
          </div>
        )}
      </div>
    );
  }

  if (event.sourceType === "memo") {
    return <div className={style.description}>{i18n.t("common:cal.pop.isMemo")}</div>;
  }

  if (event.from === "schoolCalendar") {
    return <div className={style.description}>{i18n.t("common:cal.pop.isSchool")}</div>;
  }

  if (event.from === "personalCalendar") {
    return <div className={style.description}>{i18n.t("common:cal.pop.isPersonal")}</div>;
  }

  return <></>;
};

const Index = (props: Props) => {
  const { currentUser, currentSchool } = useAuth();
  const isOwner =
    props.event.userId && String(props.event.userId) === String(currentUser?._id);

  const isSyncedEvent =
    props.event.sourceType === "enrollment" ||
    props.event.sourceType === "syllabus";

  const canModify =
    !props.readOnly &&
    props.event.type === "custom" &&
    !isSyncedEvent &&
    (props.event.scope === "school"
      ? canManageSchoolCalendar(currentUser, currentSchool?._id)
      : isOwner);

  // 활동 마감은 활동에서 고친다. 여기서 고치면 활동을 저장할 때 되돌아간다.
  const canEdit = canModify && props.event.sourceType !== "altForm";

  // 직접 만든 반복 일정의 한 회차. 수정·삭제 때 '이 날짜만'과 '반복 전체'를 고른다(#762).
  const isOccurrence =
    props.event.isRecurrenceInstance === true &&
    !!props.event.occurrenceStart &&
    (props.event.sourceType || "manual") === "manual" &&
    (props.event.recurrenceType || "none") !== "none";
  const [pendingScope, setPendingScope] = useState<"edit" | "delete" | null>(null);
  const applyScope = (applyTo: "this" | "series") => {
    const action = pendingScope;
    setPendingScope(null);
    if (action === "edit") {
      props.onEdit?.(props.event, applyTo);
      return;
    }
    if (action !== "delete" || !props.event.eventId || !props.onDelete) return;
    const message =
      applyTo === "this"
        ? i18n.t("common:cal.pop.confirmDeleteThis")
        : i18n.t("common:cal.pop.confirmDeleteSeries");
    if (!window.confirm(message)) return;
    props.onDelete(
      props.event.eventId,
      applyTo === "this" ? props.event.occurrenceStart : undefined
    );
  };

  const eventColor = resolveEventColor(props.event, props.customCategoryColors);
  const description = shownEventDescription(props.event);
  const repeat = repeatText(props.event);
  const alerts = props.readOnly ? "" : alertText(props.event);

  return (
    <Popup
      setState={props.setPopupActive}
      style={{
        width: "480px",
        display: "flex",
        flexDirection: "column",
      }}
      closeBtn
      title={props.event.title}
      contentScroll
    >
      <div className={style.section}>
        <div
          style={{
            width: "100%",
            height: "4px",
            backgroundColor: eventColor,
            borderRadius: "2px",
            marginBottom: "12px",
          }}
        />
        <div className={style.content}>
          {props.event.type === "custom" ? (
            <div
              className={style.row}
              style={{
                display: "flex",
                gap: "12px",
                alignItems: "center",
              }}
            >
              <Input
                label={i18n.t("common:cal.form.start")}
                type="text"
                appearence="flat"
                defaultValue={wallTextWithZone(props.event.eventStartText || props.event.startTimeText)}
                disabled
              />
              <Input
                label={i18n.t("common:cal.form.end")}
                type="text"
                appearence="flat"
                defaultValue={wallTextWithZone(props.event.eventEndText || props.event.endTimeText)}
                disabled
              />
            </div>
          ) : (
            <div
              className={style.row}
              style={{
                display: "flex",
                gap: "12px",
                alignItems: "flex-end",
              }}
            >
              <Input
                type="text"
                label={i18n.t("common:cal.pop.time")}
                appearence="flat"
                defaultValue={new DateItem({
                  text: props.event.startTimeText,
                }).getDayString()}
                disabled
              />

              <div
                style={{ display: "flex", gap: "12px", alignItems: "center" }}
              >
                <Input
                  type="time"
                  appearence="flat"
                  defaultValue={props.event.startTimeText.split(" ")[1]}
                  disabled
                />
                ~
                <Input
                  type="time"
                  appearence="flat"
                  defaultValue={props.event.endTimeText.split(" ")[1]}
                  disabled
                />
              </div>
            </div>
          )}
          {repeat && (
            <div className={style.row}>
              <Input label={i18n.t("common:cal.form.repeat")} type="text" appearence="flat" defaultValue={repeat} disabled />
            </div>
          )}
          {alerts && (
            <div className={style.row}>
              <Input label={i18n.t("common:cal.pop.alerts")} type="text" appearence="flat" defaultValue={alerts} disabled />
            </div>
          )}
          {props.event.location && (
            <div
              className={style.row}
              style={{
                display: "flex",
                gap: "12px",
                alignItems: "center",
                flexGrow: "2",
              }}
            >
              <Input
                label={props.event.type === "custom" ? i18n.t("common:cal.pop.place") : i18n.t("common:cal.pop.classroom")}
                type="text"
                appearence="flat"
                defaultValue={props.event.location}
                disabled
              />
            </div>
          )}

          {description && (
            <div className={style.row}>
              <Textarea
                label={i18n.t("common:cal.form.desc")}
                rows={3}
                defaultValue={description}
                disabled
              />
            </div>
          )}
        </div>
        <Divider />
        <Description event={props.event} readOnly={props.readOnly} />

        {canModify && pendingScope && (
          <div className={style.scope}>
            <div>{i18n.t(pendingScope === "edit" ? "common:cal.pop.scopeEdit" : "common:cal.pop.scopeDelete")}</div>
            <div className={style.actions}>
              <Button type="ghost" onClick={() => setPendingScope(null)}>
                {i18n.t("common:cal.cancel")}
              </Button>
              <Button type="ghost" onClick={() => applyScope("series")}>
                {i18n.t("common:cal.pop.series")}
              </Button>
              <Button type="ghost" onClick={() => applyScope("this")}>
                {i18n.t("common:cal.pop.thisOnly")}
              </Button>
            </div>
          </div>
        )}

        {canModify && !pendingScope && (
          <div className={style.actions}>
            {canEdit && (
              <Button
                type="ghost"
                onClick={() => {
                  if (!props.onEdit) return;
                  // 반복 회차는 '이 날짜만'과 '반복 전체' 중 고른다(#762).
                  if (isOccurrence) setPendingScope("edit");
                  else props.onEdit(props.event);
                }}
              >
                {i18n.t("common:cal.edit")}
              </Button>
            )}
            <Button
              type="ghost"
              onClick={() => {
                if (!props.event.eventId || !props.onDelete) return;
                if (isOccurrence) {
                  setPendingScope("delete");
                  return;
                }
                if (window.confirm(i18n.t("common:cal.pop.confirmDelete"))) {
                  props.onDelete(props.event.eventId);
                }
              }}
              style={{ color: "var(--status-error-text)" }}
            >
              {i18n.t("common:cal.delete")}
            </Button>
          </div>
        )}
      </div>
    </Popup>
  );
};

export default Index;

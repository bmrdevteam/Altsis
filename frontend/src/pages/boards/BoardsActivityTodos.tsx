import { useTranslation } from "react-i18next";
import { formatDateTimeWith } from "i18n/format";
import i18n from "i18n";
import { shownStepLabel } from "utils/approvalStepLabel";
import style from "./altBoard/altBoard.module.scss";
import Svg from "assets/svg/Svg";
import Button from "components/button/Button";
import {
  getDeadlineRemainingLabel,
  isDeadlineUrgent,
} from "./altBoard/activityDeadline";

export type TSchoolTodoItem = {
  kind: "approve" | "grade" | "outgoing" | "unsubmitted";
  boardId: string;
  boardTitle: string;
  formId: string;
  formTitle: string;
  rowId?: string;
  fieldId?: string;
  fieldLabel?: string;
  stepLabel?: string;
  respondentName?: string;
  respondentId?: string;
  currentApproverName?: string;
  currentApproverId?: string;
  currentStep?: number;
  totalSteps?: number;
  progress?: string;
  /** grade 전용 — 미확정 채점 건수 */
  pendingCount?: number;
  myResponseCount?: number;
  requiredResponseCount?: number | null;
  submittedAt?: string;
  /** approve 전용 — 들어갈 수 없는 보드에서 온 결재 */
  outside?: boolean;
  /** unsubmitted 전용 — 보드 내부 활동 카드와 맞춤 */
  quizMode?: boolean;
  assessmentMode?: boolean;
  closeAt?: string | null;
};

type Props = {
  items: TSchoolTodoItem[];
  loading?: boolean;
  onOpenTodo: (item: TSchoolTodoItem) => void;
  onGoToBoards: () => void;
};

const formatSubmittedAt = (iso?: string) => {
  if (!iso) return null;
  return formatDateTimeWith(iso, {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const unsubmittedBadgeLabel = (item: TSchoolTodoItem) => {
  if (
    item.requiredResponseCount != null &&
    item.requiredResponseCount >= 1
  ) {
    const mine = item.myResponseCount ?? 0;
    return i18n.t("boards:todo.requiredCount", {
      done: mine,
      total: item.requiredResponseCount,
    });
  }
  if (item.progress) {
    return i18n.t("boards:todo.requiredProgress", { progress: item.progress });
  }
  return i18n.t("boards:todo.unsubmitted");
};

const BoardsActivityTodos = ({
  items,
  loading,
  onOpenTodo,
  onGoToBoards,
}: Props) => {
  const { t } = useTranslation("boards");
  if (loading && items.length === 0) {
    return (
      <div className={style.emptyState} style={{ paddingTop: 40 }}>
        {t("todo.loading")}
      </div>
    );
  }

  if (!loading && items.length === 0) {
    return (
      <div
        className={style.emptyState}
        style={{
          paddingTop: 48,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 16,
        }}
      >
        <div>{t("todo.empty")}</div>
        <Button type="ghost" onClick={onGoToBoards}>
          {t("todo.goToBoards")}
        </Button>
      </div>
    );
  }

  return (
    <div style={{ paddingTop: 20 }}>
      <section className={style.formSectionPanel}>
        <div className={style.formSectionHeaderStatic}>
          <div className={style.formSectionHeaderMain}>
            <h3 className={style.formSectionTitle}>{t("todo.title")}</h3>
            <span className={style.formSectionCount}>{items.length}</span>
          </div>
        </div>
        <div className={style.formSectionBody}>
          <div className={style.formCardList}>
            {items.map((item) => {
              const key = `${item.kind}_${item.boardId}_${item.formId}_${
                item.rowId || ""
              }_${item.fieldId || ""}`;
              const submittedAt = formatSubmittedAt(item.submittedAt);

              if (item.kind === "approve") {
                return (
                  <div
                    key={key}
                    className={style.formCard}
                    title={t("todo.review")}
                    onClick={() => onOpenTodo(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpenTodo(item);
                      }
                    }}
                  >
                    <div className={style.formCardMain}>
                      <div
                        className={`${style.formCardLeadIcon} ${style.formCardLeadIconWarning}`}
                        aria-hidden
                      >
                        <Svg type="list_check" width="20px" height="20px" />
                      </div>
                      <div className={style.formCardLeft}>
                        <div className={style.formCardTitle}>
                          {item.formTitle}
                        </div>
                        <div className={style.formCardMeta}>
                          <span
                            className={`${style.formCardBadge} ${style.badgeApproval}`}
                          >
                            {shownStepLabel(item.stepLabel) || item.fieldLabel || t("todo.approve")}
                          </span>
                          <span>{item.boardTitle}</span>
                          {item.respondentName && (
                            <span>
                              {item.respondentName}
                              {item.respondentId
                                ? `(${item.respondentId})`
                                : ""}
                            </span>
                          )}
                          {submittedAt && <span>{submittedAt}</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              if (item.kind === "grade") {
                const pending =
                  item.pendingCount ??
                  (item.progress ? Number(item.progress) : 0);
                return (
                  <div
                    key={key}
                    className={style.formCard}
                    title={t("todo.grade")}
                    onClick={() => onOpenTodo(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpenTodo(item);
                      }
                    }}
                  >
                    <div className={style.formCardMain}>
                      <div
                        className={`${style.formCardLeadIcon} ${style.formCardLeadIconWarning}`}
                        aria-hidden
                      >
                        <Svg type="edit" width="20px" height="20px" />
                      </div>
                      <div className={style.formCardLeft}>
                        <div className={style.formCardTitle}>
                          {item.formTitle}
                        </div>
                        <div className={style.formCardMeta}>
                          <span
                            className={`${style.formCardBadge} ${style.formCardTypeAssessment}`}
                          >
                            {t("todo.assessment")}
                          </span>
                          <span
                            className={`${style.formCardBadge} ${style.badgePending}`}
                          >
                            {pending > 0
                              ? t("todo.gradePendingCount", { count: pending })
                              : t("todo.gradePending")}
                          </span>
                          <span>{item.boardTitle}</span>
                          {submittedAt && <span>{submittedAt}</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              if (item.kind === "outgoing") {
                return (
                  <div
                    key={key}
                    className={style.formCard}
                    title={t("todo.checkProgress")}
                    onClick={() => onOpenTodo(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpenTodo(item);
                      }
                    }}
                  >
                    <div className={style.formCardMain}>
                      <div
                        className={`${style.formCardLeadIcon} ${style.formCardLeadIconInfo}`}
                        aria-hidden
                      >
                        <Svg type="list_check" width="20px" height="20px" />
                      </div>
                      <div className={style.formCardLeft}>
                        <div className={style.formCardTitle}>
                          {item.formTitle}
                        </div>
                        <div className={style.formCardMeta}>
                          <span
                            className={`${style.formCardBadge} ${style.badgeOptional}`}
                          >
                            {item.progress
                              ? t("todo.approvalProgressWith", {
                                  progress: item.progress,
                                })
                              : t("todo.approvalProgress")}
                          </span>
                          {item.stepLabel && (
                            <span
                              className={`${style.formCardBadge} ${style.badgeApproval}`}
                            >
                              {t("todo.stepWaiting", { step: shownStepLabel(item.stepLabel) })}
                            </span>
                          )}
                          <span>{item.boardTitle}</span>
                          {item.currentApproverName && (
                            <span>
                              {item.currentApproverName}
                              {item.currentApproverId
                                ? `(${item.currentApproverId})`
                                : ""}
                            </span>
                          )}
                          {submittedAt && <span>{submittedAt}</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              // unsubmitted — 보드 내부 할 일(활동 카드) 메타와 맞춤
              const deadlineLabel = getDeadlineRemainingLabel(item.closeAt);
              return (
                <div
                  key={key}
                  className={style.formCard}
                  title={t("todo.respond")}
                  onClick={() => onOpenTodo(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpenTodo(item);
                    }
                  }}
                >
                  <div className={style.formCardMain}>
                    <div
                      className={`${style.formCardLeadIcon} ${style.formCardLeadIconPending}`}
                      aria-hidden
                    >
                      <Svg type="time" width="20px" height="20px" />
                    </div>
                    <div className={style.formCardLeft}>
                      <div className={style.formCardTitle}>
                        {item.formTitle}
                      </div>
                      <div className={style.formCardMeta}>
                        {item.quizMode && (
                          <span
                            className={`${style.formCardBadge} ${style.formCardTypeQuiz}`}
                          >
                            {t("todo.quiz")}
                          </span>
                        )}
                        {item.assessmentMode && (
                          <span
                            className={`${style.formCardBadge} ${style.formCardTypeAssessment}`}
                          >
                            {t("todo.assessment")}
                          </span>
                        )}
                        <span
                          className={`${style.formCardBadge} ${style.badgePending}`}
                        >
                          {unsubmittedBadgeLabel(item)}
                        </span>
                        <span>{item.boardTitle}</span>
                        {deadlineLabel && (
                          <span
                            className={
                              isDeadlineUrgent(item.closeAt)
                                ? style.deadlineUrgent
                                : undefined
                            }
                          >
                            {deadlineLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};

export default BoardsActivityTodos;

import useDriveAttach from "components/drive/attach/useDriveAttach";
import { ALTER_FILE_ACCEPT, isAcceptedAlterFile, isAlterFileName } from "utils/alterFiles";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  ClipboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { clockLabel } from "./formDates";
import { useTranslation } from "react-i18next";
import i18n from "i18n";
import { DEFAULT_FEEDBACK_REQUEST, visibleMessageText } from "./formAiChatProtocol";
import style from "./altBoard.module.scss";
import { TAltForm, TAltFormField } from "types/altForm";
import {
  TAIChatAttachment,
  TAIChatMessage,
  TFormAiChatSummary,
} from "types/aiChat";
import { TAltSheetRow } from "types/altSheet";
import { TMyAiUsage } from "types/dashboard";
import { DocumentView } from "components/markdown";
import { AlterAssistantBody } from "layout/navbar/alterUi";
import AiUsageBar from "components/ai/AiUsageBar";
import StudentAiCare from "components/ai/StudentAiCare";
import {
  ChatInputBar,
  ChatMessageBubble,
  chatUiStyle,
} from "layout/navbar/chatUi";
import Svg from "assets/svg/Svg";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { MESSAGE, messageFromBody } from "hooks/_message";
import { getUsageMeter } from "utils/aiUsageMeter";
import FieldDocResources from "./FieldDocResources";
import { TFormFileRef } from "./formFilePreview";
import { isAssessmentGradeChatPayload, parseAiChatSummary } from "./formAiChat";
import FormAiChatGradeResult from "./FormAiChatGradeResult";

type Props = {
  form?: TAltForm;
  formId: string;
  field: TAltFormField;
  value?: unknown;
  sessionId?: string;
  seasonId?: string;
  rowId?: string;
  disabled?: boolean;
  /** 평가 모드면 대화/피드백 스킬을 고를 수 있음 */
  assessmentMode?: boolean;
  /** 피드백 전에 작성 중 답을 저장본으로 맞춤 */
  onBeforeSend?: () => Promise<string | undefined>;
  onChange?: (summary: TFormAiChatSummary) => void;
  onRowReady?: (row: TAltSheetRow) => void;
  onPreview?: (file: TFormFileRef) => void;
};

const ATTACHMENT_LIMIT = 3;
const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

type PendingAttachment = TAIChatAttachment & {
  localId: string;
  uploading?: boolean;
};

const formAttachmentUrl = (formId: string, seasonId: string) =>
  `${process.env.REACT_APP_SERVER_URL}/api/alt-forms/${formId}/ai-chat/attachment?season=${encodeURIComponent(
    seasonId
  )}`;

const guessAttachKind = (file: File): "image" | "text" => {
  const lower = file.name.toLowerCase();
  if (file.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(lower)) {
    return "image";
  }
  return "text";
};

const collectClipboardFiles = (dt: DataTransfer | null): File[] => {
  if (!dt) return [];
  const byKey = new Map<string, File>();
  const add = (file: File | null) => {
    if (!file) return;
    const key = `${file.name}|${file.size}|${file.type}|${file.lastModified}`;
    if (!byKey.has(key)) byKey.set(key, file);
  };
  if (dt.files?.length) Array.from(dt.files).forEach(add);
  if (dt.items?.length) {
    for (const item of Array.from(dt.items)) {
      if (item.kind === "file") add(item.getAsFile());
    }
  }
  return Array.from(byKey.values());
};

const revokePreview = (item?: { previewUrl?: string }) => {
  if (item?.previewUrl?.startsWith("blob:")) {
    URL.revokeObjectURL(item.previewUrl);
  }
};

const formatBubbleTime = (dateString?: string) => {
  if (!dateString) return "";
  return clockLabel(dateString);
};

const AiChatAttachmentList = ({
  items,
  compact,
  onRemove,
}: {
  items: Array<TAIChatAttachment & { uploading?: boolean; localId?: string }>;
  compact?: boolean;
  onRemove?: (localId: string) => void;
}) => (
  <div
    className={`${style.aiChatAttachList} ${
      compact ? style.aiChatAttachListCompact : ""
    }`}
  >
    {items.map((item, index) => {
      const key = item.localId || `${item.kind}-${item.name}-${index}`;
      return (
        <div
          key={key}
          className={`${style.aiChatAttachItem} ${
            item.kind === "image" && item.previewUrl
              ? style.aiChatAttachImage
              : style.aiChatAttachFile
          } ${item.uploading ? style.aiChatAttachUploading : ""}`}
        >
          {item.kind === "image" && item.previewUrl ? (
            <img
              src={item.previewUrl}
              alt={item.name}
              className={style.aiChatAttachImg}
            />
          ) : (
            <div className={style.aiChatAttachFileInner}>
              <Svg type="file" width="18px" height="18px" />
              <span className={style.aiChatAttachFileName} title={item.name}>
                {item.uploading ? i18n.t("forms:aiChat.uploadingName", { name: item.name }) : item.name}
              </span>
            </div>
          )}
          {onRemove && item.localId ? (
            <button
              type="button"
              className={style.aiChatAttachRemove}
              onClick={() => onRemove(item.localId as string)}
              aria-label={i18n.t("forms:aiChat.removeAria", { name: item.name })}
              disabled={item.uploading}
            >
              ×
            </button>
          ) : null}
        </div>
      );
    })}
  </div>
);

const FormAiChatField = ({
  form,
  formId,
  field,
  value,
  sessionId,
  seasonId,
  rowId,
  disabled,
  assessmentMode,
  onBeforeSend,
  onChange,
  onRowReady,
  onPreview,
}: Props) => {
  const { t } = useTranslation("forms");
  const { AltFormAPI, AIAPI } = useAPIv2();
  const [messages, setMessages] = useState<TAIChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  /** 답을 기다리는 중. 답이 오면 바로 끝난다(sending은 대화를 다시 읽을 때까지 이어진다) */
  const [answering, setAnswering] = useState(false);
  const [loading, setLoading] = useState(false);
  const [myUsage, setMyUsage] = useState<TMyAiUsage | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [skill, setSkill] = useState<"chat" | "grade">("chat");
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [attachError, setAttachError] = useState("");
  const logRef = useRef<HTMLDivElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const attachMenuOpenRef = useRef(false);
  attachMenuOpenRef.current = attachMenuOpen;
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachmentsRef = useRef<PendingAttachment[]>([]);
  attachmentsRef.current = attachments;
  const guideId = useId();
  const summary = parseAiChatSummary(value);
  const loadedSessionId = sessionId || summary?.sessionId;
  const usageMeter = myUsage ? getUsageMeter(myUsage) : null;
  const usageLimitExceeded = !!usageMeter?.exceeded;
  const studentTurns =
    summary?.studentMessageCount ??
    messages.filter((msg) => msg.senderType === "student").length;
  const resourceCount =
    (field.attachments?.length || 0) + (field.links?.length || 0);
  const hasGuide = !!(field.content?.trim() || resourceCount > 0);
  const guideSummary = [
    field.content?.trim() ? t("aiChat.guide") : null,
    resourceCount > 0 ? t("aiChat.resources", { n: resourceCount }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const refreshMyUsage = useCallback(() => {
    AIAPI.RMyAiUsage()
      .then((usage) => setMyUsage(usage))
      .catch(() => {
        /* 사용량 조회 실패는 채팅을 막지 않음 */
      });
    // AIAPI 객체는 렌더마다 새로 만들어지므로 deps에서 제외
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (disabled) return;
    refreshMyUsage();
  }, [disabled, refreshMyUsage]);

  useEffect(() => {
    if (!loadedSessionId || !formId) return setMessages([]); // 대화 번호가 없어지면(응답 재사용) 옛 대화를 보이지 않는다(#2664)
    let cancelled = false;
    setLoading(true);
    AltFormAPI.RFormAiChatMessages({
      params: { _id: formId, sessionId: loadedSessionId },
    })
      .then(({ messages: next }) => {
        if (!cancelled) setMessages(next || []);
      })
      .catch((err) => {
        if (cancelled) return;
        setMessages([]);
        if (!disabled) ALERT_ERROR(err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs are unstable
  }, [formId, loadedSessionId, disabled]);

  useEffect(() => {
    const el = logRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, answering, expanded]);

  useEffect(() => {
    if (!expanded) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !attachMenuOpenRef.current) setExpanded(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [expanded]);

  const isGradeSkill = !!assessmentMode && skill === "grade";
  const attachBusy = attachments.some((item) => item.uploading);
  const readyAttachments = attachments.filter(
    (item) => !item.uploading && item.key && item.kind
  );
  const gradeAttachBlocked = isGradeSkill && attachments.length > 0;

  useEffect(() => {
    return () => {
      attachmentsRef.current.forEach(revokePreview);
    };
  }, []);

  useEffect(() => {
    if (!attachMenuOpen) return undefined;
    const onPointer = (event: MouseEvent) => {
      if (
        attachMenuRef.current &&
        !attachMenuRef.current.contains(event.target as Node)
      ) {
        setAttachMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAttachMenuOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [attachMenuOpen]);

  const removeAttachment = (localId: string) => {
    setAttachments((prev) => {
      const target = prev.find((item) => item.localId === localId);
      revokePreview(target);
      return prev.filter((item) => item.localId !== localId);
    });
  };

  const clearAttachments = () => {
    setAttachments((prev) => {
      prev.forEach(revokePreview);
      return [];
    });
  };

  const handleAttachFiles = async (files: FileList | File[] | null) => {
    if (!files?.length || disabled || sending) return;
    if (isGradeSkill) {
      setAttachError(t("aiChat.noAttachInFeedback"));
      return;
    }
    if (!formId) {
      setAttachError(t("aiChat.noForm"));
      return;
    }
    if (!seasonId) {
      setAttachError(t("aiChat.noSeason"));
      return;
    }
    const remaining = ATTACHMENT_LIMIT - attachments.length;
    if (remaining <= 0) {
      setAttachError(t("aiChat.attachLimit"));
      return;
    }
    const picked = Array.from(files).slice(0, remaining);
    setAttachMenuOpen(false);
    setAttachError("");
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (fileInputRef.current) fileInputRef.current.value = "";
    const queued: Array<{ file: File; placeholder: PendingAttachment }> = [];
    for (const file of picked) {
      if (!isAcceptedAlterFile(file)) {
        setAttachError(
          t("aiChat.unsupported")
        );
        continue;
      }
      if (file.size > ATTACHMENT_MAX_BYTES) {
        setAttachError(t("aiChat.tooLarge", { name: file.name }));
        continue;
      }
      const kind = guessAttachKind(file);
      queued.push({
        file,
        placeholder: {
          localId: `${file.name}-${file.size}-${file.lastModified}-${queued.length}-${Date.now()}`,
          kind,
          name: file.name,
          mimeType: file.type || undefined,
          previewUrl: kind === "image" ? URL.createObjectURL(file) : undefined,
          uploading: true,
        },
      });
    }
    if (!queued.length) return;
    setAttachments((prev) =>
      [...prev, ...queued.map((item) => item.placeholder)].slice(0, ATTACHMENT_LIMIT)
    );

    for (const { file, placeholder } of queued) {
      try {
        const body = new FormData();
        body.append("file", file);
        const res = await fetch(formAttachmentUrl(formId, seasonId), {
          method: "POST",
          credentials: "include",
          body,
        });
        const data = (await res.json().catch(() => ({}))) as {
          message?: string;
          attachment?: TAIChatAttachment;
        };
        if (!res.ok || !data?.attachment?.key || !data?.attachment?.kind) {
          const rawMessage =
            typeof data?.message === "string" ? data.message : "";
          throw new Error(MESSAGE.get(rawMessage) || messageFromBody(data, t("aiChat.attachFailed", { name: file.name }), res.status));
        }
        const uploaded = data.attachment as TAIChatAttachment;
        setAttachments((prev) =>
          prev.map((item) =>
            item.localId === placeholder.localId
              ? {
                  ...item,
                  kind: uploaded.kind,
                  name: uploaded.name || file.name,
                  key: uploaded.key,
                  mimeType: uploaded.mimeType,
                  uploading: false,
                }
              : item
          )
        );
      } catch (err) {
        revokePreview(placeholder);
        setAttachments((prev) =>
          prev.filter((item) => item.localId !== placeholder.localId)
        );
        setAttachError(
          err instanceof Error ? err.message : t("aiChat.attachFailed", { name: file.name })
        );
      }
    }
  };

  const driveAttach = useDriveAttach({ max: ATTACHMENT_LIMIT - attachments.length, accepts: isAlterFileName, onFiles: (files) => void handleAttachFiles(files) });

  const handlePasteAttach = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (sending || attachBusy || disabled) return;
    const files = collectClipboardFiles(event.clipboardData).filter(
      isAcceptedAlterFile
    );
    if (!files.length) return;
    event.preventDefault();
    if (isGradeSkill) {
      setAttachError(t("aiChat.noAttachInFeedback"));
      return;
    }
    void handleAttachFiles(files);
  };

  const handleSend = async () => {
    const content = draft.trim();
    if (sending || disabled || usageLimitExceeded || attachBusy || gradeAttachBlocked) {
      return;
    }
    if (!isGradeSkill && !content && readyAttachments.length === 0) return;
    setSending(true);
    setAnswering(true);
    try {
      let sendRowId = rowId;
      if (isGradeSkill && onBeforeSend) {
        sendRowId = (await onBeforeSend()) || rowId;
      }
      const result = await AltFormAPI.CFormAiChatMessage({
        params: { _id: formId },
        data: {
          fieldId: field._id,
          content:
            content || (isGradeSkill ? DEFAULT_FEEDBACK_REQUEST : ""),
          ...(sendRowId ? { rowId: sendRowId } : {}),
          ...(seasonId ? { season: seasonId } : {}),
          ...(isGradeSkill ? { skill: "assessment-grade" as const } : {}),
          ...(!isGradeSkill && readyAttachments.length
            ? {
                attachments: readyAttachments.map((item) => ({
                  kind: item.kind,
                  name: item.name,
                  key: item.key as string,
                  mimeType: item.mimeType,
                })),
              }
            : {}),
        },
      });
      setDraft("");
      clearAttachments();
      setAttachError("");
      setMessages((prev) => [...prev, ...(result.messages || [])]); // 방금 보낸 글과 답만 온다
      setAnswering(false);
      if (result.summary) onChange?.(result.summary);
      if (result.row) onRowReady?.(result.row);
      if (result.session?._id) {
        const { messages: all } = await AltFormAPI.RFormAiChatMessages({
          params: { _id: formId, sessionId: result.session._id },
        });
        setMessages(all || result.messages || []);
      }
      refreshMyUsage();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSending(false);
      setAnswering(false);
    }
  };

  const fieldUi = (
    <div
      className={`${style.aiChatField} ${
        expanded ? style.aiChatFieldExpandedInner : ""
      }`}
    >
      {hasGuide && (
        <div className={style.aiChatGuide}>
          <button
            type="button"
            className={style.aiChatGuideToggle}
            aria-expanded={guideOpen}
            aria-controls={guideId}
            onClick={() => setGuideOpen((v) => !v)}
          >
            <span className={style.aiChatGuideToggleMain}>
              <span className={style.aiChatGuideToggleTitle}>{t("aiChat.guideTitle")}</span>
              <span className={style.aiChatGuideToggleSummary}>
                {guideOpen
                  ? t("aiChat.collapse")
                  : guideSummary
                    ? t("aiChat.expandWith", { summary: guideSummary })
                    : t("aiChat.expand")}
              </span>
            </span>
            <span className={style.aiChatGuideChevron} aria-hidden>
              {guideOpen ? "▾" : "▸"}
            </span>
          </button>
          {guideOpen && (
            <div id={guideId} className={style.aiChatGuideBody}>
              {field.content?.trim() && (
                <DocumentView content={field.content} />
              )}
              <FieldDocResources
                attachments={field.attachments}
                links={field.links}
                onPreview={onPreview}
              />
            </div>
          )}
        </div>
      )}
      <div className={style.aiChatLogWrap}>
        <div className={style.aiChatLogBar}>
          <span className={style.aiChatLogBarTitle}>{t("aiChat.chat")}</span>
          <button
            type="button"
            className={style.aiChatExpandBtn}
            onClick={() => setExpanded((v) => !v)}
            aria-pressed={expanded}
            aria-label={expanded ? t("aiChat.restoreAria") : t("aiChat.enlargeAria")}
            title={expanded ? t("aiChat.restore") : t("aiChat.enlarge")}
          >
            {expanded ? t("aiChat.restore") : t("aiChat.enlarge")}
          </button>
        </div>
        <div
          className={style.aiChatLog}
          ref={logRef}
          role="log"
          aria-live="polite"
          aria-label={t("aiChat.logAria", { label: field.label || t("fieldType.aiChat") })}
        >
          {loading && messages.length === 0 && (
            <p className={style.aiChatEmpty}>{t("aiChat.loading")}</p>
          )}
          {!loading && messages.length === 0 && (
            <p className={style.aiChatEmpty}>
              {assessmentMode
                ? t("aiChat.emptyWithFeedback")
                : t("aiChat.empty")}
            </p>
          )}
          {messages.map((msg) => {
            const studentText =
              msg.senderType === "student"
                ? visibleMessageText(msg.content, msg.attachments)
                : "";
            return (
            <ChatMessageBubble
              key={msg._id}
              variant={msg.senderType === "student" ? "own" : "other"}
              sender={
                msg.senderType === "student"
                  ? disabled
                    ? msg.senderName || t("aiChat.student")
                    : t("aiChat.me")
                  : "Alter"
              }
              time={formatBubbleTime(msg.createdAt)}
            >
              {msg.senderType === "student" ? (
                <>
                  {msg.attachments?.length ? (
                    <AiChatAttachmentList items={msg.attachments} />
                  ) : null}
                  {studentText ? (
                    <div className={style.aiChatMsgText}>{studentText}</div>
                  ) : null}
                </>
              ) : form &&
                msg.skill === "assessment-grade" &&
                isAssessmentGradeChatPayload(msg.payload) ? (
                <FormAiChatGradeResult form={form} payload={msg.payload} />
              ) : (
                <div className={style.aiChatMd}>
                  <AlterAssistantBody
                    content={msg.content}
                    className={style.aiChatMd}
                  />
                </div>
              )}
            </ChatMessageBubble>
            );
          })}
          {answering && (
            <ChatMessageBubble variant="other" sender="Alter">
              {t("aiChat.answering")}
            </ChatMessageBubble>
          )}
        </div>
      </div>
      {disabled ? (
        <p className={style.aiChatNotice}>
          {studentTurns
            ? t(studentTurns === 1 ? "aiChat.turnsOne" : "aiChat.turnsMany", { n: studentTurns })
            : t("aiChat.noTurns")}
        </p>
      ) : (
        <div className={style.aiChatComposer}>
          {assessmentMode && (
            <div className={style.aiChatSkillRow} role="group" aria-label={t("aiChat.skillAria")}>
              <button
                type="button"
                className={`${style.aiChatSkillChip} ${
                  skill === "chat" ? style.aiChatSkillChipChatOn : ""
                }`}
                aria-pressed={skill === "chat"}
                onClick={() => setSkill("chat")}
              >
                {t("aiChat.chat")}
              </button>
              <button
                type="button"
                className={`${style.aiChatSkillChip} ${
                  skill === "grade" ? style.aiChatSkillChipGradeOn : ""
                }`}
                aria-pressed={skill === "grade"}
                onClick={() => setSkill("grade")}
              >
                {t("aiChat.feedback")}
              </button>
            </div>
          )}
          <AiUsageBar usage={myUsage} />
          {attachments.length > 0 && (
            <div className={style.aiChatAttachRow}>
              <AiChatAttachmentList
                items={attachments}
                compact
                onRemove={removeAttachment}
              />
            </div>
          )}
          {gradeAttachBlocked && (
            <p className={style.aiChatAttachError} role="alert">
              {t("aiChat.feedbackAttachBlock")}
            </p>
          )}
          {attachError && !gradeAttachBlocked ? (
            <p className={style.aiChatAttachError} role="alert">
              {attachError}
            </p>
          ) : null}
          <StudentAiCare />
          <ChatInputBar
            bare
            value={draft}
            onChange={setDraft}
            onSend={handleSend}
            onPaste={handlePasteAttach}
            placeholder={
              isGradeSkill
                ? t("aiChat.feedbackPlaceholder")
                : t("aiChat.placeholder")
            }
            disabled={sending || usageLimitExceeded}
            sendDisabled={
              usageLimitExceeded ||
              sending ||
              attachBusy ||
              gradeAttachBlocked ||
              (!isGradeSkill && !draft.trim() && readyAttachments.length === 0)
            }
            sendActive={
              !usageLimitExceeded &&
              !sending &&
              !attachBusy &&
              !gradeAttachBlocked &&
              (isGradeSkill || !!draft.trim() || readyAttachments.length > 0)
            }
            sendTitle={
              usageLimitExceeded
                ? t("aiChat.quota")
                : attachBusy
                  ? t("aiChat.waitUpload")
                  : gradeAttachBlocked
                    ? t("aiChat.noAttachShort")
                    : t("aiChat.send")
            }
            leftSlot={
              isGradeSkill ? null : (
                <div className={chatUiStyle.actionMenuWrap} ref={attachMenuRef}>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                    multiple
                    hidden
                    onChange={(event) => void handleAttachFiles(event.target.files)}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ALTER_FILE_ACCEPT}
                    multiple
                    hidden
                    onChange={(event) => void handleAttachFiles(event.target.files)}
                  />
                  <button
                    type="button"
                    className={chatUiStyle.slotBtn}
                    onClick={() => setAttachMenuOpen((open) => !open)}
                    aria-label={t("aiChat.attach")}
                    title={t("aiChat.attach")}
                    aria-expanded={attachMenuOpen}
                    aria-haspopup="menu"
                    disabled={
                      sending ||
                      usageLimitExceeded ||
                      attachBusy ||
                      attachments.length >= ATTACHMENT_LIMIT
                    }
                  >
                    <Svg type="plus" width="20px" height="20px" />
                  </button>
                  {attachMenuOpen && (
                    <div className={chatUiStyle.composerMenu} role="menu">
                      <button
                        type="button"
                        className={style.aiChatAttachMenuItem}
                        role="menuitem"
                        onClick={() => imageInputRef.current?.click()}
                      >
                        <Svg type="image" width="18px" height="18px" />
                        {t("aiChat.photo")}
                      </button>
                      <button
                        type="button"
                        className={style.aiChatAttachMenuItem}
                        role="menuitem"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Svg type="file" width="18px" height="18px" />
                        {t("aiChat.file")}
                      </button>
                      {driveAttach.open && (
                        <button
                          type="button"
                          className={style.aiChatAttachMenuItem}
                          role="menuitem"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            driveAttach.open?.();
                          }}
                        >
                          <Svg type="folder" width="18px" height="18px" />
                          {i18n.t("boards:drive.attach.title")}
                        </button>
                      )}
                    </div>
                  )}
                  {driveAttach.layer}
                </div>
              )
            }
          />
        </div>
      )}
    </div>
  );

  if (expanded) {
    return (
      <>
        <div className={style.aiChatExpandPlaceholder} aria-hidden />
        {createPortal(
          <div className={style.aiChatExpandRoot}>
            <button
              type="button"
              className={style.aiChatExpandBackdrop}
              aria-label={t("aiChat.closeAria")}
              onClick={() => setExpanded(false)}
            />
            <div
              className={style.aiChatFieldExpanded}
              role="dialog"
              aria-modal="true"
              aria-label={t("aiChat.enlargeLabelAria", { label: field.label || t("aiChat.studyBot") })}
            >
              {fieldUi}
            </div>
          </div>,
          document.body
        )}
      </>
    );
  }

  return fieldUi;
};

export default FormAiChatField;

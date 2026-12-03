import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import Button from "components/button/Button";
import Input from "components/input/Input";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import areaStyle from "components/textarea/textarea.module.scss";
import { altAppClient } from "./altAppClient";
import AltAppFrame from "./AltAppFrame";
import AppShare from "./AppShare";
import { applyAppChrome, readAppChrome, TBmrAccent, TBmrTheme } from "./bmrUi";
import { diffHtmlSelectors } from "./previewDiff";
import { parseAppPolicy } from "./appPolicy";
import style from "./appStudio.module.scss";

type Field = { key: string; label?: string; type?: string };
type Collection = { name: string; label?: string; fields?: Field[] };
type Submission = {
  _id: string;
  collection: string;
  createdByName?: string;
  createdAt?: string;
  data: Record<string, unknown>;
};
type Version = { revision: number; summary?: string; publishedAt?: string };
type ChatLine = { role: "user" | "assistant"; text: string; revision?: number; at?: string };

type Props = {
  formId: string;
  user?: { _id?: string; userId?: string; userName?: string } | null;
  onBack: () => void;
};

const messageOf = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const FALLBACK_SUGGESTIONS = [
  "글자를 더 크게 해 줘",
  "버튼을 더 잘 보이게 해 줘",
  "휴대폰에서도 한 화면에 들어오게 해 줘",
];
const CREATE_GREETING = "어떤 앱을 만들고 싶나요? 아래 예시를 누르거나 편하게 적어 주세요.";
const EDIT_GREETING = "이 앱을 어떻게 고칠까요? 아래 예시를 누르거나 고치고 싶은 점을 적어 주세요.";

const studioJobs = new Map<string, Promise<any>>();
const NO_HIGHLIGHT: string[] = [];
const PREVIEW_NOTE_KEY = "altsis-app-preview-notice";
const PROGRESS = ["요청 확인", "화면 작성", "미리보기 반영"];
const THEME_CHOICES: { id: TBmrTheme; label: string }[] = [
  { id: "bmr", label: "기본" },
  { id: "soft", label: "부드럽게" },
  { id: "calm", label: "차분하게" },
];
const ACCENT_CHOICES: { id: TBmrAccent; label: string; color: string }[] = [
  { id: "yellow", label: "노랑", color: "#ffdc1a" },
  { id: "cyan", label: "하늘", color: "#0abbee" },
  { id: "coral", label: "산호", color: "#ff614a" },
  { id: "green", label: "초록", color: "#02c245" },
  { id: "purple", label: "보라", color: "#7e65c1" },
];

const AltAppStudio = ({ formId, user, onBack }: Props) => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [bundle, setBundle] = useState<any>(null);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"preview" | "submissions" | "settings">("preview");
  const [device, setDevice] = useState<"phone" | "tablet" | "desktop">("desktop");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [whoCanSubmit, setWhoCanSubmit] = useState("members");
  const [whoCanSee, setWhoCanSee] = useState("own");
  const [receiving, setReceiving] = useState("open");
  const [model, setModel] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>(FALLBACK_SUGGESTIONS);
  const [shareOpen, setShareOpen] = useState(false);
  const [previousHtml, setPreviousHtml] = useState("");
  const [compare, setCompare] = useState(false);
  const [highlightSelectors, setHighlightSelectors] = useState<string[]>([]);
  const [highlightKey, setHighlightKey] = useState(0);
  const [step, setStep] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [showPreviewNote, setShowPreviewNote] = useState(
    () => window.localStorage.getItem(PREVIEW_NOTE_KEY) !== "1"
  );
  const [previewKey, setPreviewKey] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState("info");
  const [searchParams] = useSearchParams();
  const [phonePane, setPhonePane] = useState<"chat" | "stage">("chat");
  const [phoneStudio, setPhoneStudio] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches
  );
  const abortRef = useRef<AbortController | null>(null);

  const markChange = (before: string, after: string) => {
    if (!before || !after || before === after || before.includes("앱을 만들고 있어요")) return;
    setPreviousHtml(before);
    setCompare(false);
    const selectors = diffHtmlSelectors(before, after);
    setHighlightSelectors(selectors.length ? selectors : ["main"]);
    setHighlightKey((value) => value + 1);
  };
  const scroller = useRef<HTMLDivElement>(null);

  const applyBundle = (data: any) => {
    setBundle(data);
    setTitle(data.form?.title || "");
    setDescription(data.form?.description || "");
    const share = data.app?.share || {};
    setWhoCanSubmit(share.whoCanSubmit || "members");
    setWhoCanSee(share.whoCanSee || "own");
    setReceiving(data.app?.status === "closed" ? "paused" : "open");
    setCode(data.app?.html || "");
    const chat = Array.isArray(data.app?.chat) ? data.app.chat : [];
    if (chat.length) setLines(chat);
    const nextSuggestions = Array.isArray(data.app?.suggestions) && data.app.suggestions.length
      ? data.app.suggestions
      : FALLBACK_SUGGESTIONS;
    setSuggestions(nextSuggestions);
  };

  const load = () => altAppClient.detail(formId).then((data) => {
    applyBundle(data);
    return data;
  });

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [lines, busy]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const apply = () => setPhoneStudio(media.matches);
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (searchParams.get("panel") === "settings") {
      setTab("settings");
      setPhonePane("stage");
    }
  }, [formId, searchParams]);

  const send = async (text: string, mode: "draft" | "edit") => {
    const message = text.trim();
    if (!message || busy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLines((prev) => [...prev, { role: "user", text: message }]);
    setDraft("");
    setBusy(true);
    setStep(0);
    setNotice("");
    const timers = [window.setTimeout(() => setStep(1), 350), window.setTimeout(() => setStep(2), 800)];
    try {
      const result = await altAppClient.studio(formId, {
        message,
        mode,
        ...(model.trim() ? { model: model.trim() } : {}),
      }, controller.signal);
      const chat = Array.isArray(result.app?.chat) ? result.app.chat : null;
      if (chat && chat.length) setLines(chat);
      else setLines((prev) => [...prev, { role: "assistant", text: result.reply || "화면을 만들었습니다." }]);
      if (Array.isArray(result.app?.suggestions) && result.app.suggestions.length) {
        setSuggestions(result.app.suggestions);
      }
      if (result.app?.html) {
        markChange(html, result.app.html);
        setCode(result.app.html);
      }
      if (result.form?.title) setTitle(result.form.title);
      if (result.form?.description != null) setDescription(result.form.description);
      if (result.app?.share) {
        setWhoCanSubmit(result.app.share.whoCanSubmit || "members");
        setWhoCanSee(result.app.share.whoCanSee || "own");
      }
      setBundle((prev: any) => ({ ...(prev || {}), ...result }));
      setTab("preview");
      setPhonePane("stage");
    } catch (error) {
      const aborted = controller.signal.aborted || (error as { code?: string })?.code === "ERR_CANCELED";
      setLines((prev) => [...prev, {
        role: "assistant",
        text: aborted ? "만들기를 멈췄습니다." : messageOf(error, "만들지 못했습니다. 다시 말해 주세요."),
      }]);
    } finally {
      timers.forEach((timer) => window.clearTimeout(timer));
      setBusy(false);
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      let data: any = null;
      try {
        data = await altAppClient.detail(formId);
      } catch (error) {
        if (alive) setNotice(messageOf(error, "앱을 불러오지 못했습니다."));
        return;
      }
      if (!alive) return;
      applyBundle(data);
      loadSubmissions().catch(() => undefined);
      const key = `altsis-app-prompt:${formId}`;
      const prompt = sessionStorage.getItem(key);
      const chat = Array.isArray(data.app?.chat) ? data.app.chat : [];
      if (!prompt) return;
      if (chat.some((line: ChatLine) => line.role === "user" && line.text === prompt)) {
        sessionStorage.removeItem(key);
        return;
      }
      let job = studioJobs.get(formId);
      if (!job) {
        job = altAppClient.studio(formId, { message: prompt, mode: "draft" }).finally(() => {
          studioJobs.delete(formId);
        });
        studioJobs.set(formId, job);
      }
      setBusy(true);
      try {
        const result = await job;
        if (!alive) return;
        sessionStorage.removeItem(key);
        markChange(data?.app?.html || "", result.app?.html || "");
        applyBundle(result);
        setLines(Array.isArray(result.app?.chat) && result.app.chat.length
          ? result.app.chat
          : [{ role: "user", text: prompt }, { role: "assistant", text: result.reply || "화면을 만들었습니다." }]);
      } catch (error) {
        if (!alive) return;
        setLines((prev) => [...prev, { role: "user", text: prompt }, { role: "assistant", text: messageOf(error, "만들지 못했습니다. 다시 말해 주세요.") }]);
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => { alive = false; };
  }, [formId]);

  const html = bundle?.app?.html || "";
  const published = !!bundle?.app?.hasPublished;
  const dirty = !!bundle?.app?.hasUnpublishedChanges;
  const publishLabel = !published ? "게시하기" : dirty ? "다시 게시하기" : "게시됨";
  const revision = bundle?.app?.htmlRevision || 1;
  const chrome = readAppChrome(html);
  const saveChrome = (patch: { theme?: TBmrTheme; accent?: TBmrAccent }) => {
    const next = applyAppChrome(html, patch);
    setCode(next);
    setBundle((prev: any) => ({ ...(prev || {}), app: { ...(prev?.app || {}), html: next } }));
    altAppClient.update(formId, { html: next }).catch((error) => setNotice(messageOf(error, "모습을 저장하지 못했습니다.")));
  };

  const publish = async () => {
    setBusy(true);
    setNotice("");
    try {
      const result = await altAppClient.publish(formId);
      setBundle(result);
      setCode(result.app?.html || "");
      setNotice("게시했습니다. 이제 학생에게 이 화면이 보입니다.");
    } catch (error) {
      setNotice(messageOf(error, "게시하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = async () => {
    setBusy(true);
    setNotice("");
    try {
      await altAppClient.update(formId, {
        title,
        description,
        whoCanSubmit,
        whoCanSee,
        ...(published ? { receiving } : {}),
        ...(advanced ? { html: code } : {}),
      });
      await load();
      setNotice("설정을 저장했습니다. 학생에게 보이게 하려면 게시하기를 누르세요.");
    } catch (error) {
      setNotice(messageOf(error, "저장하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const loadSubmissions = async () => {
    const result = await altAppClient.submissions(formId);
    setCollections(result.collections || []);
    setSubmissions(result.records || []);
  };

  const loadVersions = async () => {
    const result = await altAppClient.versions(formId);
    setVersions(result.versions || []);
  };

  useEffect(() => {
    if (tab === "submissions") {
      loadSubmissions().catch((error) => setNotice(messageOf(error, "제출된 내용을 불러오지 못했습니다.")));
    }
    if (tab === "settings") {
      loadVersions().catch(() => setVersions([]));
    }
  }, [tab, formId]);

  const activeCollection = collections[0];
  const fields = activeCollection?.fields || [];
  const rows = useMemo(
    () => submissions.filter((row) => !activeCollection || row.collection === activeCollection.name),
    [submissions, activeCollection]
  );

  const downloadCsv = () => {
    const headers = ["남긴 사람", "시각", ...fields.map((field) => field.label || field.key)];
    const body = rows.map((row) => [
      row.createdByName || "",
      row.createdAt ? new Date(row.createdAt).toLocaleString("ko-KR") : "",
      ...fields.map((field) => row.data?.[field.key] ?? ""),
    ]);
    const csv = `\uFEFF${[headers, ...body]
      .map((line) => line.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${title || "제출된내용"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const width = device === "phone" ? 390 : device === "tablet" ? 768 : "100%";
  const boardName = bundle?.boardName || bundle?.access?.boardName || "보드";
  const token = bundle?.app?.runnerToken || "";
  const iconSrc = currentUser?.academyId && token ? `/${currentUser.academyId}/apps/${token}/icon.png` : "";
  const policy = parseAppPolicy(html);
  const lastAssistant = lines.reduce((found, line, index) => (line.role === "assistant" ? index : found), -1);
  const clock = (value?: string) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
  };
  const openRunner = () => {
    if (token && currentUser?.academyId) navigate(`/${currentUser.academyId}/apps/${token}`);
  };
  const setPermission = (id: "camera" | "geolocation", on: boolean) => {
    const nextIds = policy.permissions.filter((item) => item !== id);
    if (on) nextIds.push(id);
    const value = nextIds.join(" ");
    let next = html;
    if (/data-permissions="/i.test(next)) {
      next = next.replace(/data-permissions="[^"]*"/i, `data-permissions="${value}"`);
    } else if (/<html\b/i.test(next)) {
      next = next.replace(/<html\b/i, `<html data-permissions="${value}"`);
    }
    setCode(next);
    setBundle((prev: any) => ({ ...(prev || {}), app: { ...(prev?.app || {}), html: next } }));
    altAppClient.update(formId, { html: next }).catch((error) => setNotice(messageOf(error, "기능을 저장하지 못했습니다.")));
  };
  const restoreLine = (revision?: number) => {
    if (!revision) return;
    altAppClient.restoreDraft(formId, revision)
      .then((result) => {
        applyBundle(result);
        setNotice("그 화면으로 되돌렸습니다. 학생에게 보이게 하려면 다시 게시하세요.");
      })
      .catch((error) => setNotice(messageOf(error, "되돌리지 못했습니다.")));
  };

  const hasBuiltApp = Boolean(html) && !html.includes("앱을 만들고 있어요");
  const greeting = lines.length === 0
    ? (hasBuiltApp || published ? EDIT_GREETING : CREATE_GREETING)
    : "";

  return (
    <div className={style.studio}>
      <header className={style.top}>
        <div className={style.topLeft}>
          <button type="button" className={`${style.iconBtn} ${style.backBtn}`} aria-label="뒤로" onClick={onBack}>
            <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          {iconSrc ? <img className={style.appIcon} src={iconSrc} alt="" /> : <span className={style.appIcon} />}
          <div className={style.ident}>
            <div className={style.crumb}>{boardName} <span>›</span> 활동</div>
            <div className={style.identRow}>
              <b>{title || "새 앱"}</b>
              <span className={published ? style.badgeLive : style.badgeDraft}>{published ? "게시됨" : "초안"}</span>
              <span className={style.ver}>v{revision}</span>
            </div>
          </div>
        </div>
        <div className={`${style.seg} ${style.desktopTabs}`} role="tablist">
          <button type="button" className={tab === "preview" ? style.on : ""} onClick={() => setTab("preview")}>미리보기</button>
          <button type="button" className={tab === "submissions" ? style.on : ""} onClick={() => setTab("submissions")}>
            제출된 내용 {rows.length > 0 && <i>{rows.length}</i>}
          </button>
          <button type="button" className={tab === "settings" ? style.on : ""} onClick={() => setTab("settings")}>설정</button>
        </div>
        <div className={`${style.topRight} ${style.desktopTools}`}>
          {tab === "preview" && (
            <div className={style.seg} role="group" aria-label="화면 크기">
              {(["phone", "tablet", "desktop"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className={device === kind ? style.on : ""}
                  aria-label={kind === "phone" ? "휴대폰" : kind === "tablet" ? "태블릿" : "컴퓨터"}
                  onClick={() => setDevice(kind)}
                >
                  <span className={`${style.deviceIcon} ${style[kind]}`} />
                </button>
              ))}
            </div>
          )}
          <span className={style.vsep} />
          <div className={style.moreWrap}>
            <button type="button" className={style.ghost} onClick={() => setHistoryOpen((value) => !value)}>기록</button>
            {historyOpen && (
              <div className={style.moreMenu}>
                {versions.length === 0 && <p className={style.note}>아직 게시한 적이 없습니다.</p>}
                {versions.map((version) => (
                  <button
                    key={version.revision}
                    type="button"
                    onClick={() => {
                      setHistoryOpen(false);
                      altAppClient.restoreVersion(formId, version.revision)
                        .then(() => load())
                        .then(() => setNotice("이전 화면을 초안으로 되돌렸습니다."))
                        .catch((error) => setNotice(messageOf(error, "되돌리지 못했습니다.")));
                    }}
                  >
                    v{version.revision}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className={style.moreWrap}>
            <button type="button" className={style.iconBtn} aria-label="더보기" onClick={() => setMoreOpen((value) => !value)}>⋯</button>
            {moreOpen && (
              <div className={style.moreMenu}>
                <button type="button" onClick={() => { setShareOpen(true); setMoreOpen(false); }}>나누기</button>
                <button type="button" onClick={() => { setMoreOpen(false); openRunner(); }}>앱 열기</button>
              </div>
            )}
          </div>
          <Button type="solid" disabled={busy || (!dirty && published)} onClick={publish}>{publishLabel}</Button>
        </div>
        <div className={style.phoneBar}>
          <div className={style.seg} role="tablist" aria-label="휴대폰 화면">
            <button type="button" className={phonePane === "chat" ? style.on : ""} onClick={() => setPhonePane("chat")}>대화</button>
            <button type="button" className={phonePane === "stage" && tab === "preview" ? style.on : ""} onClick={() => { setPhonePane("stage"); setTab("preview"); }}>미리보기</button>
            <button type="button" className={phonePane === "stage" && tab === "submissions" ? style.on : ""} onClick={() => { setPhonePane("stage"); setTab("submissions"); }}>
              제출 {rows.length > 0 && <i>{rows.length}</i>}
            </button>
            <button type="button" className={phonePane === "stage" && tab === "settings" ? style.on : ""} onClick={() => { setPhonePane("stage"); setTab("settings"); }}>설정</button>
          </div>
          <Button type="solid" disabled={busy || (!dirty && published)} onClick={publish}>{published && !dirty ? "게시됨" : "게시"}</Button>
        </div>
      </header>
      <div className={`${style.main} ${phoneStudio && phonePane === "chat" ? style.chatPane : style.stagePane}`}>
        <section className={style.chat}>
          <div className={style.chatHd}>
            <div className={style.chatBrand}>
              <span className={style.ava} />
              <b>Alter</b>
              <span>앱 만들기 도우미</span>
            </div>
            <button type="button" className={style.iconBtn} aria-label="새 대화" onClick={() => { setLines([]); setDraft(""); }}>+</button>
          </div>
          <div className={style.chatList} ref={scroller}>
            <div className={style.day}>오늘</div>
            {greeting && <p className={style.aiText}>{greeting}</p>}
            {lines.map((line, index) => {
              if (line.role === "user") {
                return <div key={index} className={style.msgUser}>{line.text}</div>;
              }
              const latest = index === lastAssistant;
              const points = latest
                ? line.text.split(/(?<=[.。])\s+/).map((item) => item.trim()).filter(Boolean).slice(0, 3)
                : [];
              return (
                <div key={index} className={style.msgAi}>
                  <span className={style.ava} />
                  <div>
                    <div className={style.aiName}>Alter {clock(line.at) && <small>{clock(line.at)}</small>}</div>
                    <div className={style.aiText}>{line.text}</div>
                    {latest && points.length > 0 && (
                      <div className={style.changes}>
                        <div className={style.changesHd}>
                          <span><i className={style.ver}>v{line.revision || revision}</i> 바꾼 내용 {points.length}가지</span>
                          {line.revision && <button type="button" onClick={() => restoreLine(line.revision)}>되돌리기</button>}
                        </div>
                        <ul>{points.map((point) => <li key={point}>{point}</li>)}</ul>
                      </div>
                    )}
                    {!latest && line.revision && (bundle?.app?.savedRevisions || []).includes(line.revision) && (
                      <button type="button" className={style.restore} onClick={() => restoreLine(line.revision)}>
                        <i className={style.ver}>v{line.revision}</i> 이 버전으로 되돌리기
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {busy && <p className={style.note}>{PROGRESS[step]}… <button type="button" onClick={() => abortRef.current?.abort()}>취소</button></p>}
            {notice && <p className={style.note}>{notice}</p>}
          </div>
          <div className={style.chatFoot}>
            <div className={style.chips}>
              {suggestions.map((example) => (
                <button key={example} type="button" onClick={() => send(example, html && !html.includes("앱을 만들고 있어요") ? "edit" : "draft")}>{example}</button>
              ))}
            </div>
            <form
              className={style.composer}
              onSubmit={(event) => {
                event.preventDefault();
                send(draft, html && !html.includes("앱을 만들고 있어요") ? "edit" : "draft");
              }}
            >
              <textarea
                aria-label="앱에게 할 말"
                value={draft}
                placeholder="고치고 싶은 점을 말해 주세요"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    send(draft, html && !html.includes("앱을 만들고 있어요") ? "edit" : "draft");
                  }
                }}
              />
              <div className={style.composerBar}>
                <span />
                <div className={style.composerSend}>
                  <span>Enter로 보내기</span>
                  <Button type={draft.trim() ? "solid" : "ghost"} disabled={busy || !draft.trim()} onClick={() => send(draft, html && !html.includes("앱을 만들고 있어요") ? "edit" : "draft")}>보내기</Button>
                </div>
              </div>
            </form>
          </div>
        </section>
        {tab === "preview" && (
          <section className={style.preview}>
            <div className={style.pvBar}>
              <span>미리보기 · 저장되지 않는 예시 데이터</span>
              <span className={style.pvActions}>
                <button type="button" onClick={() => setPreviewKey((value) => value + 1)}>처음부터</button>
                <button type="button" onClick={openRunner}>크게 보기</button>
                {previousHtml && (
                  <button type="button" onClick={() => setCompare((value) => !value)}>{compare ? "지금 화면" : "이전과 비교"}</button>
                )}
              </span>
            </div>
            {showPreviewNote && (
              <button
                type="button"
                className={style.dismiss}
                onClick={() => {
                  window.localStorage.setItem(PREVIEW_NOTE_KEY, "1");
                  setShowPreviewNote(false);
                }}
              >
                안내 닫기
              </button>
            )}
            <div className={style.pvWrap}>
              <div className={style.frame} style={{ width }}>
                <div className={style.chrome}>
                  <span className={style.dots}><i /><i /><i /></span>
                  <span className={style.url}>{title || "앱"} · {boardName}</span>
                </div>
                <AltAppFrame
                  key={previewKey}
                  html={compare && previousHtml ? previousHtml : html}
                  highlightSelectors={compare ? NO_HIGHLIGHT : highlightSelectors}
                  highlightKey={highlightKey}
                  formId={formId}
                  runnerToken={token}
                  user={user}
                  preview
                  appMeta={{ title, boardName, roleLabel: "선생님" }}
                />
              </div>
            </div>
          </section>
        )}
        {tab === "submissions" && (
          <section className={style.sheet}>
            <div className={style.sheetBar}>
              <Button type="ghost" onClick={downloadCsv}>표로 내려받기</Button>
            </div>
            {rows.length === 0 ? <p className={style.note}>아직 제출된 내용이 없습니다.</p> : (
              <div className={style.tableWrap}>
                <table>
                  <thead>
                    <tr>
                      <th>남긴 사람</th>
                      <th>시각</th>
                      {fields.map((field) => <th key={field.key}>{field.label || field.key}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row._id}>
                        <td>{row.createdByName || "이름 없음"}</td>
                        <td>{row.createdAt ? new Date(row.createdAt).toLocaleString("ko-KR") : ""}</td>
                        {fields.map((field) => <td key={field.key}>{String(row.data?.[field.key] ?? "")}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
        {tab === "settings" && (
          <section className={style.settings}>
            <nav className={style.sNav}>
              {[
                ["info", "기본 정보"],
                ["look", "모습"],
                ["who", "누가 쓰나요"],
                ["caps", "쓰는 기능"],
                ["advanced", "고급"],
              ].map(([id, label]) => (
                <button key={id} type="button" className={settingsSection === id ? style.on : ""} onClick={() => { setSettingsSection(id); document.getElementById(`set-${id}`)?.scrollIntoView({ block: "start" }); }}>{label}</button>
              ))}
            </nav>
            <div className={style.cards}>
              <article className={style.card} id="set-info">
                  <h3>기본 정보</h3>
                  <p>보드에서 학생들에게 보이는 이름과 설명이에요.</p>
                  <div className={style.nameRow}>
                    {iconSrc ? <img className={style.appIcon} src={iconSrc} alt="" /> : <span className={style.appIcon} />}
                    <Input label="이름" appearence="flat" value={title} onChange={(event: { target: { value: string } }) => setTitle(event.target.value)} />
                  </div>
                  <div className={areaStyle.textarea_container}>
                    <label className={areaStyle.label}>설명</label>
                    <textarea className={areaStyle.textarea} value={description} onChange={(event) => setDescription(event.target.value)} />
                  </div>
                </article>
                <article className={style.card} id="set-look">
                  <div className={style.cardHead}>
                    <div>
                      <h3>모습</h3>
                      <p>바꿔도 Alter를 다시 부르지 않아요. 바로 미리보기에 반영돼요.</p>
                    </div>
                    <div className={style.swatches}>
                      {ACCENT_CHOICES.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={chrome.accent === item.id ? style.swatchOn : style.swatch}
                          style={{ background: item.color }}
                          aria-label={item.label}
                          onClick={() => saveChrome({ accent: item.id })}
                        />
                      ))}
                    </div>
                  </div>
                  <div className={style.themes}>
                    {THEME_CHOICES.map((item) => (
                      <button key={item.id} type="button" className={chrome.theme === item.id ? style.themeOn : style.theme} onClick={() => saveChrome({ theme: item.id })}>
                        <span className={item.id === "bmr" ? style.thumbHard : item.id === "soft" ? style.thumbSoft : style.thumbCalm}>Aa</span>
                        {item.id === "bmr" ? "기본 · 또렷하게" : item.label}
                      </button>
                    ))}
                  </div>
                </article>
                <article className={style.card} id="set-who">
                  <h3>누가 쓰나요</h3>
                  <div className={style.opts}>
                    <button type="button" className={whoCanSubmit === "members" ? style.optOn : style.opt} onClick={() => setWhoCanSubmit("members")}>
                      <b>참여하는 사람 모두</b><span>보드 학생이 각자 기록을 남겨요</span>
                    </button>
                    <button type="button" className={whoCanSubmit === "staff" ? style.optOn : style.opt} onClick={() => setWhoCanSubmit("staff")}>
                      <b>선생님만</b><span>선생님만 남기고 학생은 봐요</span>
                    </button>
                    <button type="button" className={whoCanSee === "own" ? style.optOn : style.opt} onClick={() => setWhoCanSee("own")}>
                      <b>내 기록만 보기</b><span>학생은 자기 기록만 봐요</span>
                    </button>
                    <button type="button" className={whoCanSee === "all" ? style.optOn : style.opt} onClick={() => setWhoCanSee("all")}>
                      <b>서로 보기</b><span>다른 친구 기록도 볼 수 있어요</span>
                    </button>
                  </div>
                  {published && (
                    <div className={style.opts}>
                      <button type="button" className={receiving === "open" ? style.optOn : style.opt} onClick={() => setReceiving("open")}><b>받는 중</b><span>지금 내용을 받아요</span></button>
                      <button type="button" className={receiving === "paused" ? style.optOn : style.opt} onClick={() => setReceiving("paused")}><b>잠시 멈춤</b><span>새 내용을 받지 않아요</span></button>
                    </div>
                  )}
                </article>
                <article className={style.card} id="set-caps">
                  <h3>쓰는 기능</h3>
                  <p>앱이 쓰는 기능이에요. 켠 것만 학생 기기에서 물어봐요.</p>
                  <div className={style.cap}>
                    <div><b>카메라</b><span>사진을 찍어 남겨요</span></div>
                    <ToggleSwitch checked={policy.permissions.includes("camera")} onChange={(on) => setPermission("camera", on)} />
                  </div>
                  <div className={style.cap}>
                    <div><b>위치</b><span>이 앱은 위치를 사용해요</span></div>
                    <ToggleSwitch checked={policy.permissions.includes("geolocation")} onChange={(on) => setPermission("geolocation", on)} />
                  </div>
                </article>
                <article className={style.card} id="set-advanced">
                  <button type="button" className={style.advancedBtn} onClick={() => setAdvanced((value) => !value)}>
                    고급 <span>{advanced ? "접기" : "펼치기"}</span>
                  </button>
                  {advanced && (
                    <>
                      <Input label="AI 이름" appearence="flat" value={model} placeholder="비우면 학교 기본값을 씁니다" onChange={(event: { target: { value: string } }) => setModel(event.target.value)} />
                      <div className={areaStyle.textarea_container}>
                        <label className={areaStyle.label}>화면 원본</label>
                        <textarea className={areaStyle.textarea} value={code} rows={8} onChange={(event) => setCode(event.target.value)} />
                      </div>
                    </>
                  )}
                </article>
              <div className={style.saveRow}>
                <Button type="solid" disabled={busy} onClick={saveSettings}>설정 저장</Button>
              </div>
            </div>
          </section>
        )}
      </div>
      {shareOpen && token && currentUser?.academyId && (
        <AppShare
          academyId={currentUser.academyId}
          token={token}
          shortCode={bundle?.app?.shortCode || ""}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
};

export default AltAppStudio;

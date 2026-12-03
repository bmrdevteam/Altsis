import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import { altAppClient } from "./altAppClient";
import AltAppFrame from "./AltAppFrame";
import AppShare from "./AppShare";
import { applyAppChrome, readAppChrome, TBmrAccent, TBmrTheme } from "./bmrUi";
import { diffHtmlSelectors } from "./previewDiff";
import { APP_LIB_LABELS, APP_PERMISSION_LABELS, APP_PROVIDER_LABELS, parseAppPolicy, policyLabels } from "./appPolicy";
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
type ChatLine = { role: "user" | "assistant"; text: string; revision?: number };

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

  const width = device === "phone" ? 390 : device === "tablet" ? 820 : "100%";

  return (
    <div className={style.studio}>
      <section className={style.chat}>
        <div className={style.chatHead}>
          <button type="button" className={style.back} onClick={onBack}>목록</button>
          <div className={style.chatTitle}>
            <h2>{title || "새 앱"}</h2>
            <div className={style.chatMeta}>
              <span className={published ? style.badgeOn : style.badge}>{published ? "게시됨" : "초안"}</span>
              <span className={style.version}>v{revision}</span>
            </div>
          </div>
        </div>
        <div className={style.messages} ref={scroller}>
          {lines.length === 0 && (
            <div className={style.intro}>
              <p>어떤 앱을 만들고 싶나요?</p>
              <p>아래 예시를 누르거나, 만들고 싶은 모습을 편하게 적어 주세요.</p>
            </div>
          )}
          {lines.map((line, index) => (
            <div key={index} className={`${style.bubble} ${line.role === "user" ? style.user : style.assistant}`}>
              <div>{line.text}</div>
              {line.role === "assistant" && line.revision && (bundle?.app?.savedRevisions || []).includes(line.revision) && (
                <button
                  type="button"
                  className={style.revert}
                  onClick={() => {
                    altAppClient.restoreDraft(formId, line.revision as number)
                      .then((result) => {
                        applyBundle(result);
                        setNotice("그 화면으로 되돌렸습니다. 학생에게 보이게 하려면 다시 게시하세요.");
                      })
                      .catch((error) => setNotice(messageOf(error, "되돌리지 못했습니다.")));
                  }}
                >
                  이 버전으로 되돌리기
                </button>
              )}
            </div>
          ))}
          {busy && (
            <div className={style.progress} role="status">
              {PROGRESS.map((label, index) => (
                <span key={label} className={index === step ? style.progressOn : ""}>{label}</span>
              ))}
              <button type="button" onClick={() => abortRef.current?.abort()}>취소</button>
            </div>
          )}
          <div className={style.chips}>
            {suggestions.map((example) => (
              <button key={example} type="button" onClick={() => send(example, html && !html.includes("앱을 만들고 있어요") ? "edit" : "draft")}>{example}</button>
            ))}
          </div>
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
          />
          <button className={draft.trim() ? style.sendOn : style.send} type="submit" disabled={busy || !draft.trim()}>보내기</button>
        </form>
      </section>
      <section className={style.stage}>
        <div className={style.stageHead}>
          <h2>{title || "새 앱"}</h2>
          <div className={style.tabs}>
            <button type="button" className={tab === "preview" ? style.on : ""} onClick={() => setTab("preview")}>미리보기</button>
            <button type="button" className={tab === "submissions" ? style.on : ""} onClick={() => setTab("submissions")}>제출된 내용</button>
            <button type="button" className={tab === "settings" ? style.on : ""} onClick={() => setTab("settings")}>설정</button>
          </div>
          <div className={style.actions}>
            {tab === "preview" && (
              <div className={style.segment} role="group" aria-label="화면 크기">
                {(["phone", "tablet", "desktop"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className={device === kind ? style.on : ""}
                    aria-label={kind === "phone" ? "휴대폰" : kind === "tablet" ? "태블릿" : "컴퓨터"}
                    title={kind === "phone" ? "휴대폰" : kind === "tablet" ? "태블릿" : "컴퓨터"}
                    onClick={() => setDevice(kind)}
                  >
                    <span className={`${style.deviceIcon} ${style[kind]}`} />
                  </button>
                ))}
              </div>
            )}
            <div className={style.moreWrap}>
              <button type="button" className={style.iconBtn} aria-label="더보기" onClick={() => setMoreOpen((value) => !value)}>⋯</button>
              {moreOpen && (
                <div className={style.moreMenu}>
                  <button type="button" onClick={() => { setShareOpen(true); setMoreOpen(false); }}>나누기</button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      if (bundle?.app?.runnerToken && currentUser?.academyId) {
                        navigate(`/${currentUser.academyId}/apps/${bundle.app.runnerToken}`);
                      }
                    }}
                  >
                    앱 열기
                  </button>
                </div>
              )}
            </div>
            {published && dirty && (
              <span className={style.draftBadge}>
                게시되지 않은 수정 {Math.max(1, Number(bundle?.app?.unpublishedEdits || 1))}개
              </span>
            )}
            <button className={style.publish} type="button" disabled={busy || (!dirty && published)} onClick={publish}>
              {publishLabel}
            </button>
          </div>
        </div>
        {notice && <p className={style.note} style={{ padding: "8px 16px 0" }}>{notice}</p>}
        {tab === "preview" && (
          <div className={style.canvas}>
            {(showPreviewNote || previousHtml) && (
              <div className={style.previewTools}>
                {showPreviewNote && (
                  <p className={style.note}>
                    이 화면의 예시는 저장되지 않습니다. 학생에게 보이는 모습은 게시한 뒤 앱 열기에서 확인하세요.
                    <button
                      type="button"
                      onClick={() => {
                        window.localStorage.setItem(PREVIEW_NOTE_KEY, "1");
                        setShowPreviewNote(false);
                      }}
                    >
                      닫기
                    </button>
                  </p>
                )}
                {previousHtml && (
                  <button type="button" className={`${style.choice} ${compare ? style.on : ""}`} onClick={() => setCompare((value) => !value)}>
                    {compare ? "지금 화면" : "이전과 비교"}
                  </button>
                )}
              </div>
            )}
            <div className={style.device} style={{ width }}>
              <AltAppFrame
                html={compare && previousHtml ? previousHtml : html}
                highlightSelectors={compare ? NO_HIGHLIGHT : highlightSelectors}
                highlightKey={highlightKey}
                formId={formId}
                runnerToken={bundle?.app?.runnerToken}
                user={user}
                preview
                appMeta={{ title, boardName: bundle?.boardName || bundle?.access?.boardName || "", roleLabel: "선생님" }}
              />
            </div>
          </div>
        )}
        {tab === "submissions" && (
          <div className={style.panel} style={{ padding: 16 }}>
            <div className={style.actions} style={{ marginBottom: 12 }}>
              <button type="button" className={style.choice} onClick={downloadCsv}>표로 내려받기</button>
            </div>
            {rows.length === 0 ? (
              <p className={style.note}>아직 제출된 내용이 없습니다.</p>
            ) : (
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
          </div>
        )}
        {tab === "settings" && (
          <div className={style.panel}>
            <div className={style.settingsPage}>
              <section className={style.group}>
                <h3>기본 정보</h3>
                <label>이름<input value={title} onChange={(event) => setTitle(event.target.value)} /></label>
                <label>설명<textarea value={description} onChange={(event) => setDescription(event.target.value)} /></label>
                <div>
                  <div className={style.fieldLabel}>모습</div>
                  <div className={style.choices}>
                    {THEME_CHOICES.map((item) => (
                      <button key={item.id} type="button" className={`${style.choice} ${chrome.theme === item.id ? style.on : ""}`} onClick={() => saveChrome({ theme: item.id })}>{item.label}</button>
                    ))}
                  </div>
                  <div className={style.swatches}>
                    {ACCENT_CHOICES.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`${style.swatch} ${chrome.accent === item.id ? style.on : ""}`}
                        style={{ background: item.color }}
                        aria-label={item.label}
                        title={item.label}
                        onClick={() => saveChrome({ accent: item.id })}
                      />
                    ))}
                  </div>
                </div>
              </section>
              <section className={style.group}>
                <h3>누가 쓰나요</h3>
                <div>
                  <div className={style.fieldLabel}>누가 내용을 남길 수 있나요?</div>
                  <div className={style.choices}>
                    <button type="button" className={`${style.choice} ${whoCanSubmit === "members" ? style.on : ""}`} onClick={() => setWhoCanSubmit("members")}>참여하는 사람</button>
                    <button type="button" className={`${style.choice} ${whoCanSubmit === "staff" ? style.on : ""}`} onClick={() => setWhoCanSubmit("staff")}>선생님만</button>
                  </div>
                </div>
                <div>
                  <div className={style.fieldLabel}>다른 사람의 내용을 볼 수 있나요?</div>
                  <div className={style.choices}>
                    <button type="button" className={`${style.choice} ${whoCanSee === "own" ? style.on : ""}`} onClick={() => setWhoCanSee("own")}>내 것만</button>
                    <button type="button" className={`${style.choice} ${whoCanSee === "all" ? style.on : ""}`} onClick={() => setWhoCanSee("all")}>모두</button>
                  </div>
                </div>
                {published && (
                  <div>
                    <div className={style.fieldLabel}>지금 내용을 받을까요?</div>
                    <div className={style.choices}>
                      <button type="button" className={`${style.choice} ${receiving === "open" ? style.on : ""}`} onClick={() => setReceiving("open")}>받는 중</button>
                      <button type="button" className={`${style.choice} ${receiving === "paused" ? style.on : ""}`} onClick={() => setReceiving("paused")}>잠시 멈춤</button>
                    </div>
                  </div>
                )}
              </section>
              <section className={style.group}>
                <h3>쓰는 기능</h3>
                {(() => {
                  const policy = parseAppPolicy(html);
                  const libs = policyLabels(policy.libs, APP_LIB_LABELS);
                  const permissions = policyLabels(policy.permissions, APP_PERMISSION_LABELS);
                  const providers = policyLabels(policy.providers, APP_PROVIDER_LABELS);
                  if (!libs.length && !permissions.length && !providers.length) {
                    return <p className={style.note}>추가 기능이 없습니다.</p>;
                  }
                  return (
                    <dl className={style.featureList}>
                      <div><dt>화면</dt><dd>{libs.length ? libs.join(", ") : "없음"}</dd></div>
                      <div><dt>권한</dt><dd>{permissions.length ? permissions.join(", ") : "없음"}</dd></div>
                      <div><dt>외부 자료</dt><dd>{providers.length ? providers.join(", ") : "없음"}</dd></div>
                    </dl>
                  );
                })()}
              </section>
              <div className={style.settingsActions}>
                <button type="button" className={style.publish} disabled={busy} onClick={saveSettings}>설정 저장</button>
              </div>
              <section className={style.group}>
                <button type="button" className={style.advancedToggle} onClick={() => setAdvanced((value) => !value)}>
                  고급
                  <span>{advanced ? "접기" : "펼치기"}</span>
                </button>
                {advanced && (
                  <div className={style.settings}>
                    <label>
                      AI 이름
                      <input value={model} placeholder="비우면 학교 기본값을 씁니다" onChange={(event) => setModel(event.target.value)} />
                    </label>
                    <label>
                      화면 원본
                      <textarea className={style.code} value={code} onChange={(event) => setCode(event.target.value)} />
                    </label>
                    <div>
                      <div>이전 게시</div>
                      {versions.length === 0 && <p className={style.note}>아직 게시한 적이 없습니다.</p>}
                      {versions.map((version) => (
                        <div key={version.revision} className={style.actions} style={{ marginTop: 8 }}>
                          <span>{version.publishedAt ? new Date(version.publishedAt).toLocaleString("ko-KR") : "게시"}</span>
                          <button
                            type="button"
                            className={style.choice}
                            onClick={() => {
                              altAppClient.restoreVersion(formId, version.revision)
                                .then(() => load())
                                .then(() => setNotice("이전 화면을 초안으로 되돌렸습니다. 학생에게 보이게 하려면 다시 게시하세요."))
                                .catch((error) => setNotice(messageOf(error, "되돌리지 못했습니다.")));
                            }}
                          >
                            이 화면으로 되돌리기
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </section>
      {shareOpen && bundle?.app?.runnerToken && currentUser?.academyId && (
        <AppShare
          academyId={currentUser.academyId}
          token={bundle.app.runnerToken}
          shortCode={bundle.app.shortCode || ""}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
};

export default AltAppStudio;

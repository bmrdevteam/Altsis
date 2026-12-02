import { useEffect, useMemo, useRef, useState } from "react";
import { altAppClient } from "./altAppClient";
import AltAppFrame from "./AltAppFrame";
import style from "./appStudio.module.scss";

type Share = { whoCanSubmit?: string; whoCanSee?: string };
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
type ChatLine = { role: "user" | "assistant"; text: string };

type Props = {
  formId: string;
  user?: { _id?: string; userId?: string; userName?: string } | null;
  onBack: () => void;
};

const messageOf = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const EXAMPLES = [
  "버튼을 초록색으로 바꿔 줘",
  "제목을 「우리 반 독서록」으로 바꿔 줘",
];

const AltAppStudio = ({ formId, user, onBack }: Props) => {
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
  const started = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);

  const load = () =>
    altAppClient.detail(formId).then((data) => {
      setBundle(data);
      setTitle(data.form?.title || "");
      setDescription(data.form?.description || "");
      const share: Share = data.app?.share || {};
      setWhoCanSubmit(share.whoCanSubmit || "members");
      setWhoCanSee(share.whoCanSee || "own");
      setReceiving(data.app?.status === "closed" ? "paused" : "open");
      setCode(data.app?.html || "");
      return data;
    });

  useEffect(() => {
    load().catch((error) => setNotice(messageOf(error, "앱을 불러오지 못했습니다.")));
  }, [formId]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [lines, busy]);

  const send = async (text: string, mode: "draft" | "edit") => {
    const message = text.trim();
    if (!message || busy) return;
    setLines((prev) => [...prev, { role: "user", text: message }]);
    setDraft("");
    setBusy(true);
    setNotice("");
    try {
      const result = await altAppClient.studio(formId, {
        message,
        mode,
        ...(model.trim() ? { model: model.trim() } : {}),
      });
      setLines((prev) => [...prev, { role: "assistant", text: result.reply || "화면을 만들었습니다." }]);
      if (result.app?.html) setCode(result.app.html);
      if (result.form?.title) setTitle(result.form.title);
      if (result.form?.description != null) setDescription(result.form.description);
      if (result.app?.share) {
        setWhoCanSubmit(result.app.share.whoCanSubmit || "members");
        setWhoCanSee(result.app.share.whoCanSee || "own");
      }
      setBundle((prev: any) => ({ ...(prev || {}), ...result }));
      setTab("preview");
    } catch (error) {
      setLines((prev) => [...prev, { role: "assistant", text: messageOf(error, "만들지 못했습니다. 다시 말해 주세요.") }]);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (started.current) return;
    const key = `altsis-app-prompt:${formId}`;
    const prompt = sessionStorage.getItem(key);
    if (!prompt) return;
    started.current = true;
    sessionStorage.removeItem(key);
    send(prompt, "draft");
  }, [formId]);

  const html = bundle?.app?.html || "";
  const published = !!bundle?.app?.hasPublished;
  const dirty = !!bundle?.app?.hasUnpublishedChanges;
  const publishLabel = !published ? "게시하기" : dirty ? "다시 게시하기" : "게시됨";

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
          <h2>Alter</h2>
        </div>
        <div className={style.messages} ref={scroller}>
          {lines.length === 0 && (
            <div className={style.bubble + " " + style.assistant}>
              어떤 앱을 만들고 싶나요? 만든 뒤에는 고치고 싶은 점을 이어서 말해 주세요.
            </div>
          )}
          {lines.map((line, index) => (
            <div key={index} className={`${style.bubble} ${line.role === "user" ? style.user : style.assistant}`}>
              {line.text}
            </div>
          ))}
          {busy && <div className={style.bubble + " " + style.assistant}>만들고 있어요…</div>}
        </div>
        <div className={style.chips}>
          {EXAMPLES.map((example) => (
            <button key={example} type="button" onClick={() => send(example, html ? "edit" : "draft")}>{example}</button>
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
          />
          <button className={style.publish} type="submit" disabled={busy || !draft.trim()}>보내기</button>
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
              <div className={style.devices}>
                <button type="button" className={device === "phone" ? style.on : ""} onClick={() => setDevice("phone")}>휴대폰</button>
                <button type="button" className={device === "tablet" ? style.on : ""} onClick={() => setDevice("tablet")}>태블릿</button>
                <button type="button" className={device === "desktop" ? style.on : ""} onClick={() => setDevice("desktop")}>컴퓨터</button>
              </div>
            )}
            <button className={style.publish} type="button" disabled={busy || (!dirty && published)} onClick={publish}>
              {publishLabel}
            </button>
          </div>
        </div>
        {notice && <p className={style.note} style={{ padding: "8px 16px 0" }}>{notice}</p>}
        {tab === "preview" && (
          <div className={style.canvas}>
            <p className={style.note}>미리보기는 저장되지 않는 예시입니다. 학생 기록은 바뀌지 않아요.</p>
            <div className={style.device} style={{ width }}>
              <AltAppFrame
                html={html}
                formId={formId}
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
          <div className={style.panel} style={{ padding: 16 }}>
            <div className={style.settings}>
              <label>이름<input value={title} onChange={(event) => setTitle(event.target.value)} /></label>
              <label>설명<textarea value={description} onChange={(event) => setDescription(event.target.value)} /></label>
              <div>
                <div>누가 내용을 남길 수 있나요?</div>
                <div className={style.choices}>
                  <button type="button" className={`${style.choice} ${whoCanSubmit === "members" ? style.on : ""}`} onClick={() => setWhoCanSubmit("members")}>참여하는 사람</button>
                  <button type="button" className={`${style.choice} ${whoCanSubmit === "staff" ? style.on : ""}`} onClick={() => setWhoCanSubmit("staff")}>선생님만</button>
                </div>
              </div>
              <div>
                <div>다른 사람의 내용을 볼 수 있나요?</div>
                <div className={style.choices}>
                  <button type="button" className={`${style.choice} ${whoCanSee === "own" ? style.on : ""}`} onClick={() => setWhoCanSee("own")}>내 것만</button>
                  <button type="button" className={`${style.choice} ${whoCanSee === "all" ? style.on : ""}`} onClick={() => setWhoCanSee("all")}>모두</button>
                </div>
              </div>
              {published && (
                <div>
                  <div>지금 내용을 받을까요?</div>
                  <div className={style.choices}>
                    <button type="button" className={`${style.choice} ${receiving === "open" ? style.on : ""}`} onClick={() => setReceiving("open")}>받는 중</button>
                    <button type="button" className={`${style.choice} ${receiving === "paused" ? style.on : ""}`} onClick={() => setReceiving("paused")}>잠시 멈춤</button>
                  </div>
                </div>
              )}
              <button type="button" className={style.publish} disabled={busy} onClick={saveSettings}>설정 저장</button>
              <div className={style.advanced}>
                <button type="button" className={style.choice} onClick={() => setAdvanced((value) => !value)}>
                  {advanced ? "고급 설정 숨기기" : "고급 설정"}
                </button>
                {advanced && (
                  <div className={style.settings} style={{ marginTop: 12 }}>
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
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

export default AltAppStudio;

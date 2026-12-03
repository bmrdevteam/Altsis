import { useEffect, useState } from "react";
import Button from "components/button/Button";
import { altAppClient } from "./altAppClient";
import AltAppFrame from "./AltAppFrame";
import style from "./altApp.module.scss";

type TabId = "use" | "screen" | "data" | "files" | "share";

type Field = { key: string; label?: string; type: string; required?: boolean };
type Collection = { name: string; label?: string; fields?: Field[] };
type RecordRow = { _id: string; data: Record<string, unknown>; createdAt?: string };

type Props = {
  formId: string;
  canManage: boolean;
  user?: { _id?: string; userId?: string; userName?: string } | null;
  onBack: () => void;
};

const TEMPLATES = [
  {
    id: "request",
    collection: "requests",
    title: "신청",
    text: "화면만 바꾸고, 이 앱의 requests 기록 묶음을 준비합니다.",
    done: "화면을 신청 예제로 바꿨습니다. 이 앱의 기록과 파일은 그대로이고, requests 기록 묶음을 준비했습니다.",
  },
  {
    id: "booking",
    collection: "bookings",
    title: "자리 예약",
    text: "화면만 바꾸고, 이 앱의 bookings 기록 묶음을 준비합니다.",
    done: "화면을 자리 예약 예제로 바꿨습니다. 이 앱의 기록과 파일은 그대로이고, bookings 기록 묶음을 준비했습니다.",
  },
  {
    id: "chat",
    collection: "messages",
    title: "채팅",
    text: "화면만 바꾸고, 이 앱의 messages 기록 묶음을 준비합니다.",
    done: "화면을 채팅 예제로 바꿨습니다. 이 앱의 기록과 파일은 그대로이고, messages 기록 묶음을 준비했습니다.",
  },
];

const POLICY_LABEL: Record<string, string> = {
  submission: "제출함",
  shared: "공유 목록",
  dashboard: "현황판",
};

const messageOf = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const AltAppView = ({ formId, canManage, user, onBack }: Props) => {
  const [tab, setTab] = useState<TabId>("use");
  const [bundle, setBundle] = useState<any>(null);
  const [html, setHtml] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [activeCollection, setActiveCollection] = useState("");
  const [assets, setAssets] = useState<any[]>([]);
  const [collectionName, setCollectionName] = useState("items");
  const [fieldKey, setFieldKey] = useState("title");
  const [fieldType, setFieldType] = useState("string");
  const [publicToken, setPublicToken] = useState("");
  const [preview, setPreview] = useState<{ id: string; url: string } | null>(null);
  const [assetVersion, setAssetVersion] = useState(0);
  const [pendingImport, setPendingImport] = useState<any>(null);

  const load = () =>
    altAppClient.detail(formId).then((data) => {
      setBundle(data);
      setHtml(data.app?.html || "");
      const first = data.collections?.[0]?.name || "";
      setActiveCollection((current: string) => current || first);
      return data;
    }).catch((error) => {
      setMessage(messageOf(error, "앱을 불러오지 못했습니다."));
      return null;
    });

  useEffect(() => {
    load();
  }, [formId]);

  const staff = canManage && bundle?.access?.isStaff;
  const tabs: { id: TabId; label: string }[] = staff
    ? [
        { id: "use", label: "사용" },
        { id: "screen", label: "화면" },
        { id: "data", label: "데이터" },
        { id: "files", label: "파일" },
        { id: "share", label: "공개" },
      ]
    : [{ id: "use", label: "사용" }];

  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true);
    setMessage("");
    try {
      await work();
      setMessage(done);
      await load();
    } catch (error) {
      setMessage(messageOf(error, "저장하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const loadRecords = async (name: string) => {
    setActiveCollection(name);
    const result = await altAppClient.records(formId, { collection: name, limit: 50 });
    setRecords(result.records || []);
    setMessage("");
  };

  useEffect(() => {
    if (tab === "data" && activeCollection) {
      loadRecords(activeCollection).catch((error) => setMessage(messageOf(error, "기록을 불러오지 못했습니다.")));
    }
    if (tab === "files") {
      altAppClient.assets(formId).then((result) => setAssets(result.assets || [])).catch(() => setAssets([]));
    }
  }, [tab, activeCollection, formId, assetVersion]);

  const fields: Field[] = (bundle?.collections || []).find((item: Collection) => item.name === activeCollection)?.fields || [];
  const publicUrl = publicToken ? `${window.location.origin}/apps/p/${publicToken}` : "";

  return (
    <div className={style.page}>
      <header className={style.header}>
        <div className={style.titleBlock}>
          <button type="button" onClick={onBack}>목록으로</button>
          <h1 className={style.title}>{bundle?.form?.title || "웹앱"}</h1>
          <p className={style.meta}>
            {POLICY_LABEL[bundle?.app?.policyTemplate] || "웹앱"}
            {" · "}
            {bundle?.form?.isDraft ? "만든 사람에게만 보임" : "보드 멤버에게 보임"}
            {bundle?.app?.status === "closed" ? " · 마감" : ""}
          </p>
        </div>
        {staff && (
          <div className={style.actions}>
            <Button
              type="ghost"
              disabled={busy}
              onClick={() => run(
                () => altAppClient.update(formId, { memberVisible: !!bundle?.form?.isDraft }),
                bundle?.form?.isDraft ? "보드 멤버에게 앱을 열었습니다." : "앱을 다시 숨겼습니다."
              )}
            >
              {bundle?.form?.isDraft ? "멤버에게 공개" : "멤버에게 숨기기"}
            </Button>
            <Button
              type="ghost"
              disabled={busy}
              onClick={() => run(
                () => altAppClient.update(formId, { status: bundle?.app?.status === "closed" ? "open" : "closed" }),
                bundle?.app?.status === "closed" ? "앱을 다시 열었습니다." : "새 기록을 받지 않습니다."
              )}
            >
              {bundle?.app?.status === "closed" ? "다시 열기" : "마감"}
            </Button>
          </div>
        )}
      </header>
      <div className={style.tabs} role="tablist">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`${style.tab} ${tab === item.id ? style.tabActive : ""}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {message && <p className={style.note} role="status">{message}</p>}

      {tab === "use" && (
        <div className={style.panel}>
          {staff && (
            <>
              <p className={style.meta}>
                예제 버튼은 새 데이터베이스를 열지 않습니다. 이 앱의 기록과 파일은 남고, 화면과 필요한 기록 묶음만 준비합니다.
                {" "}
                연결됨: {(bundle?.collections || []).map((item: Collection) => item.label || item.name).join(", ") || "기록 없음"}
                {" · "}
                파일 {bundle?.assetCount ?? 0}개
              </p>
            <div className={style.templateGrid}>
              {TEMPLATES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={style.template}
                  disabled={busy}
                  onClick={() => run(async () => {
                    await altAppClient.applyTemplate(formId, item.id);
                    setActiveCollection(item.collection);
                  }, item.done)}
                >
                  <strong>{item.title} 예제</strong>
                  <span>{item.text}</span>
                </button>
              ))}
            </div>
            </>
          )}
          <AltAppFrame key={bundle?.app?.htmlRevision || "new"} html={bundle?.app?.html || ""} formId={formId} user={user} />
        </div>
      )}

      {tab === "screen" && staff && (
        <div className={style.split}>
          <textarea className={style.editor} aria-label="HTML" value={html} onChange={(event) => setHtml(event.target.value)} />
          <div className={style.panel}>
            <AltAppFrame html={html} formId={formId} user={user} />
            <div className={style.row}>
              <Button type="solid" disabled={busy} onClick={() => run(() => altAppClient.update(formId, { html }), "화면을 저장했습니다. 기록은 그대로입니다.")}>화면 저장</Button>
              <Button type="ghost" onClick={async () => {
                const packed = await altAppClient.exportPackage(formId);
                const blob = new Blob([JSON.stringify(packed, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = "altsis-app-package.json";
                link.click();
                URL.revokeObjectURL(url);
              }}>패키지 내보내기</Button>
            </div>
              <label className={style.field}>
              패키지 가져오기
              <input aria-label="패키지 가져오기" type="file" accept="application/json,.json" onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                try {
                  const packed = JSON.parse(await file.text());
                  const manifest = packed.manifest || packed;
                  const names = (manifest.collections || []).map((item: Collection) => item.name).filter(Boolean);
                  setPendingImport(packed);
                  setMessage(`가져오기 전 확인: ${manifest.title || "웹앱"} · 권한 ${manifest.policyTemplate || "submission"} · 기록 ${names.join(", ") || "없음"}. 이 앱의 기존 기록과 파일은 유지됩니다.`);
                } catch {
                  setPendingImport(null);
                  setMessage("패키지 파일을 읽지 못했습니다.");
                }
              }} />
            </label>
            {pendingImport && (
              <Button type="solid" disabled={busy} onClick={() => run(async () => {
                await altAppClient.importPackage(formId, pendingImport);
                setPendingImport(null);
              }, "패키지를 가져왔습니다. 이미 있는 기록과 파일은 유지됩니다.")}>이 내용으로 가져오기</Button>
            )}
          </div>
        </div>
      )}

      {tab === "data" && staff && (
        <div className={style.panel}>
          <div className={style.card}>
            <div className={style.row}>
              <label className={style.field}>기록 이름
                <input aria-label="기록 이름" value={collectionName} onChange={(event) => setCollectionName(event.target.value)} />
              </label>
              <label className={style.field}>필드
                <input aria-label="필드 키" value={fieldKey} onChange={(event) => setFieldKey(event.target.value)} />
              </label>
              <label className={style.field}>타입
                <select aria-label="필드 타입" value={fieldType} onChange={(event) => setFieldType(event.target.value)}>
                  {["string", "number", "boolean", "date", "file", "relation"].map((type) => <option key={type}>{type}</option>)}
                </select>
              </label>
              <Button type="solid" disabled={busy} onClick={() => run(async () => {
                const current = (bundle?.collections || []).find((item: Collection) => item.name === collectionName);
                const nextFields = [...(current?.fields || []).filter((field: Field) => field.key !== fieldKey), { key: fieldKey, label: fieldKey, type: fieldType, required: false }];
                await altAppClient.saveCollection(formId, { name: collectionName, label: collectionName, fields: nextFields });
                setActiveCollection(collectionName);
              }, "필드를 저장했습니다.")}>필드 저장</Button>
            </div>
          </div>
          <div className={style.row}>
            {(bundle?.collections || []).map((collection: Collection) => (
              <button key={collection.name} type="button" className={`${style.tab} ${activeCollection === collection.name ? style.tabActive : ""}`} onClick={() => {
                loadRecords(collection.name).catch((error) => setMessage(messageOf(error, "기록을 불러오지 못했습니다.")));
              }}>
                {collection.label || collection.name}
              </button>
            ))}
          </div>
          <div className={style.tableWrap}>
            <table>
              <thead>
                <tr>
                  {fields.map((field) => <th key={field.key}>{field.label || field.key}</th>)}
                  <th>관리</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record._id}>
                    {fields.map((field) => <td key={field.key}>{String(record.data?.[field.key] ?? "")}</td>)}
                    <td>
                      <button type="button" onClick={async () => {
                        await altAppClient.deleteRecord(formId, record._id);
                        setRecords((prev) => prev.filter((item) => item._id !== record._id));
                      }}>삭제</button>
                    </td>
                  </tr>
                ))}
                {records.length === 0 && (
                  <tr><td colSpan={Math.max(fields.length, 1) + 1}>아직 기록이 없습니다. 사용 화면에서 추가해 보세요.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "files" && staff && (
        <div className={style.panel}>
          <p className={style.meta}>이 앱의 비공개 저장소입니다. 화면에는 주소 대신 파일 id를 넣고, 미리보기는 짧은 서명 주소로 엽니다.</p>
          <label className={style.field}>
            로고나 첨부 올리기
            <input aria-label="파일 올리기" type="file" accept="image/*,.pdf" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              run(async () => {
                await altAppClient.upload(formId, file, "asset");
                setAssetVersion((version) => version + 1);
              }, "파일을 이 앱 저장소에 저장했습니다. 목록의 id를 화면에서 사용할 수 있습니다.");
            }} />
          </label>
          <ul>
            {assets.map((asset) => (
              <li key={asset._id}>
                {asset.originalName} · <code>{asset._id}</code>
                <button type="button" onClick={() => navigator.clipboard.writeText(String(asset._id))}>id 복사</button>
                {String(asset.mimeType || "").startsWith("image/") && (
                  <button type="button" onClick={async () => {
                    try {
                      const signed = await altAppClient.assetUrl(formId, asset._id);
                      const url = signed.url || signed.preSignedUrl;
                      if (!url) {
                        setMessage("미리보기 주소를 받지 못했습니다.");
                        return;
                      }
                      setPreview({ id: asset._id, url });
                      setMessage("");
                    } catch (error) {
                      setMessage(messageOf(error, "미리보기를 열지 못했습니다."));
                    }
                  }}>미리보기</button>
                )}
                {preview && preview.id === asset._id && (
                  <img className={style.preview} src={preview.url} alt={asset.originalName || "올린 이미지"} />
                )}
              </li>
            ))}
            {assets.length === 0 && <li>올린 파일이 없습니다.</li>}
          </ul>
        </div>
      )}

      {tab === "share" && staff && (
        <div className={style.panel}>
          <p className={style.meta}>외부 링크를 만들면 보드 멤버에게도 앱이 보입니다. 토큰은 만든 직후에만 확인할 수 있습니다.</p>
          <div className={style.row}>
            <Button type="solid" disabled={busy} onClick={() => run(async () => {
              const issued = await altAppClient.createPublicLink(formId, { mode: "submit" });
              setPublicToken(issued.token);
            }, "제출 링크를 만들었습니다.")}>외부 제출 링크</Button>
            <Button type="ghost" disabled={busy} onClick={() => run(async () => {
              const issued = await altAppClient.createPublicLink(formId, { mode: "read" });
              setPublicToken(issued.token);
            }, "읽기 링크를 만들었습니다.")}>외부 읽기 링크</Button>
          </div>
          {publicUrl && (
            <label className={style.field}>
              공개 주소
              <input className={style.linkBox} readOnly value={publicUrl} aria-label="공개 주소" />
              <Button type="ghost" onClick={() => navigator.clipboard.writeText(publicUrl)}>주소 복사</Button>
            </label>
          )}
          <ul>
            {(bundle?.links || []).map((link: any) => (
              <li key={link._id}>
                {link.mode === "read" ? "읽기" : "제출"} · {link.revokedAt ? "꺼짐" : "켜짐"}
                {link.expiresAt ? ` · ${new Date(link.expiresAt).toLocaleString()}` : ""}
                {!link.revokedAt && (
                  <button type="button" onClick={() => run(() => altAppClient.revokePublicLink(formId, link._id), "링크를 껐습니다.")}>끄기</button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default AltAppView;

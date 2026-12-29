import { messageFromResponse } from "hooks/_message";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatFullDateTime } from "i18n/format";
import DriveAttach from "components/drive/attach/DriveAttach";
import { isPictureName } from "components/drive/attach/attachFiles";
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
  },
  {
    id: "booking",
    collection: "bookings",
  },
  {
    id: "chat",
    collection: "messages",
  },
] as const;

const POLICIES = ["submission", "shared", "dashboard"] as const;

const messageOf = messageFromResponse;

const AltAppView = ({ formId, canManage, user, onBack }: Props) => {
  const { t } = useTranslation("forms");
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
      setMessage(messageOf(error, t("app.loadFailed")));
      return null;
    });

  useEffect(() => {
    load();
  }, [formId]);

  const staff = canManage && bundle?.access?.isStaff;
  const tabs: { id: TabId; label: string }[] = staff
    ? [
        { id: "use", label: t("app.tab.use") },
        { id: "screen", label: t("app.tab.screen") },
        { id: "data", label: t("app.tab.data") },
        { id: "files", label: t("app.tab.files") },
        { id: "share", label: t("app.tab.share") },
      ]
    : [{ id: "use", label: t("app.tab.use") }];

  const uploadAsset = (file: File) =>
    run(async () => {
      await altAppClient.upload(formId, file, "asset");
      setAssetVersion((version) => version + 1);
    }, t("app.uploaded"));

  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true);
    setMessage("");
    try {
      await work();
      setMessage(done);
      await load();
    } catch (error) {
      setMessage(messageOf(error, t("app.saveFailed")));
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
      loadRecords(activeCollection).catch((error) => setMessage(messageOf(error, t("app.recordsFailed"))));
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
          <button type="button" onClick={onBack}>{t("app.back")}</button>
          <h1 className={style.title}>{bundle?.form?.title || t("app.fallback")}</h1>
          <p className={style.meta}>
            {POLICIES.includes(bundle?.app?.policyTemplate) ? t(`app.policy.${bundle.app.policyTemplate as (typeof POLICIES)[number]}`) : t("app.fallback")}
            {" · "}
            {bundle?.form?.isDraft ? t("app.draftOnly") : t("app.membersVisible")}
            {bundle?.app?.status === "closed" ? t("app.closedSuffix") : ""}
          </p>
        </div>
        {staff && (
          <div className={style.actions}>
            <Button
              type="ghost"
              disabled={busy}
              onClick={() => run(
                () => altAppClient.update(formId, { memberVisible: !!bundle?.form?.isDraft }),
                bundle?.form?.isDraft ? t("app.opened") : t("app.hidden")
              )}
            >
              {bundle?.form?.isDraft ? t("app.publish") : t("app.hide")}
            </Button>
            <Button
              type="ghost"
              disabled={busy}
              onClick={() => run(
                () => altAppClient.update(formId, { status: bundle?.app?.status === "closed" ? "open" : "closed" }),
                bundle?.app?.status === "closed" ? t("app.reopened") : t("app.closedDone")
              )}
            >
              {bundle?.app?.status === "closed" ? t("app.reopen") : t("app.close")}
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
                {t("app.tplNote")}
                {" "}
                {t("app.linked", { names: (bundle?.collections || []).map((item: Collection) => item.label || item.name).join(", ") || t("app.noCollections") })}
                {" · "}
                {t((bundle?.assetCount ?? 0) === 1 ? "app.fileCountOne" : "app.fileCountMany", { n: bundle?.assetCount ?? 0 })}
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
                  }, t(`app.tpl.${item.id}.done`))}
                >
                  <strong>{t("app.tplExample", { title: t(`app.tpl.${item.id}.title`) })}</strong>
                  <span>{t(`app.tpl.${item.id}.text`)}</span>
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
              <Button type="solid" disabled={busy} onClick={() => run(() => altAppClient.update(formId, { html }), t("app.screenSaved"))}>{t("app.saveScreen")}</Button>
              <Button type="ghost" onClick={async () => {
                const packed = await altAppClient.exportPackage(formId);
                const blob = new Blob([JSON.stringify(packed, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = "altsis-app-package.json";
                link.click();
                URL.revokeObjectURL(url);
              }}>{t("app.export")}</Button>
            </div>
              <label className={style.field}>
              {t("app.import")}
              <input aria-label={t("app.import")} type="file" accept="application/json,.json" onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                try {
                  const packed = JSON.parse(await file.text());
                  const manifest = packed.manifest || packed;
                  const names = (manifest.collections || []).map((item: Collection) => item.name).filter(Boolean);
                  setPendingImport(packed);
                  setMessage(t("app.importCheck", { title: manifest.title || t("app.fallback"), policy: manifest.policyTemplate || "submission", names: names.join(", ") || t("app.none") }));
                } catch {
                  setPendingImport(null);
                  setMessage(t("app.importReadFailed"));
                }
              }} />
            </label>
            {pendingImport && (
              <Button type="solid" disabled={busy} onClick={() => run(async () => {
                await altAppClient.importPackage(formId, pendingImport);
                setPendingImport(null);
              }, t("app.imported"))}>{t("app.importConfirm")}</Button>
            )}
          </div>
        </div>
      )}

      {tab === "data" && staff && (
        <div className={style.panel}>
          <div className={style.card}>
            <div className={style.row}>
              <label className={style.field}>{t("app.collectionName")}
                <input aria-label={t("app.collectionName")} value={collectionName} onChange={(event) => setCollectionName(event.target.value)} />
              </label>
              <label className={style.field}>{t("app.field")}
                <input aria-label={t("app.fieldKeyAria")} value={fieldKey} onChange={(event) => setFieldKey(event.target.value)} />
              </label>
              <label className={style.field}>{t("app.type")}
                <select aria-label={t("app.fieldTypeAria")} value={fieldType} onChange={(event) => setFieldType(event.target.value)}>
                  {["string", "number", "boolean", "date", "file", "relation"].map((type) => <option key={type}>{type}</option>)}
                </select>
              </label>
              <Button type="solid" disabled={busy} onClick={() => run(async () => {
                const current = (bundle?.collections || []).find((item: Collection) => item.name === collectionName);
                const nextFields = [...(current?.fields || []).filter((field: Field) => field.key !== fieldKey), { key: fieldKey, label: fieldKey, type: fieldType, required: false }];
                await altAppClient.saveCollection(formId, { name: collectionName, label: collectionName, fields: nextFields });
                setActiveCollection(collectionName);
              }, t("app.fieldSaved"))}>{t("app.saveField")}</Button>
            </div>
          </div>
          <div className={style.row}>
            {(bundle?.collections || []).map((collection: Collection) => (
              <button key={collection.name} type="button" className={`${style.tab} ${activeCollection === collection.name ? style.tabActive : ""}`} onClick={() => {
                loadRecords(collection.name).catch((error) => setMessage(messageOf(error, t("app.recordsFailed"))));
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
                  <th>{t("app.manage")}</th>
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
                      }}>{t("app.delete")}</button>
                    </td>
                  </tr>
                ))}
                {records.length === 0 && (
                  <tr><td colSpan={Math.max(fields.length, 1) + 1}>{t("app.noRecords")}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "files" && staff && (
        <div className={style.panel}>
          <p className={style.meta}>{t("app.storageNote")}</p>
          <label className={style.field}>
            {t("app.upload")}
            <input aria-label={t("app.uploadAria")} type="file" accept="image/*,.pdf" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) uploadAsset(file);
            }} />
          </label>
          <DriveAttach max={1} accepts={(name) => isPictureName(name) || /\.pdf$/i.test(name)} onFiles={([file]) => uploadAsset(file)} />
          <ul>
            {assets.map((asset) => (
              <li key={asset._id}>
                {asset.originalName} · <code>{asset._id}</code>
                <button type="button" onClick={() => navigator.clipboard.writeText(String(asset._id))}>{t("app.copyId")}</button>
                {String(asset.mimeType || "").startsWith("image/") && (
                  <button type="button" onClick={async () => {
                    try {
                      const signed = await altAppClient.assetUrl(formId, asset._id);
                      const url = signed.url || signed.preSignedUrl;
                      if (!url) {
                        setMessage(t("app.previewUrlFailed"));
                        return;
                      }
                      setPreview({ id: asset._id, url });
                      setMessage("");
                    } catch (error) {
                      setMessage(messageOf(error, t("app.previewFailed")));
                    }
                  }}>{t("app.preview")}</button>
                )}
                {preview && preview.id === asset._id && (
                  <img className={style.preview} src={preview.url} alt={asset.originalName || t("app.uploadedImage")} />
                )}
              </li>
            ))}
            {assets.length === 0 && <li>{t("app.noFiles")}</li>}
          </ul>
        </div>
      )}

      {tab === "share" && staff && (
        <div className={style.panel}>
          <p className={style.meta}>{t("app.shareNote")}</p>
          <div className={style.row}>
            <Button type="solid" disabled={busy} onClick={() => run(async () => {
              const issued = await altAppClient.createPublicLink(formId, { mode: "submit" });
              setPublicToken(issued.token);
            }, t("app.submitLinkMade"))}>{t("app.submitLink")}</Button>
            <Button type="ghost" disabled={busy} onClick={() => run(async () => {
              const issued = await altAppClient.createPublicLink(formId, { mode: "read" });
              setPublicToken(issued.token);
            }, t("app.readLinkMade"))}>{t("app.readLink")}</Button>
          </div>
          {publicUrl && (
            <label className={style.field}>
              {t("app.publicUrl")}
              <input className={style.linkBox} readOnly value={publicUrl} aria-label={t("app.publicUrl")} />
              <Button type="ghost" onClick={() => navigator.clipboard.writeText(publicUrl)}>{t("app.copyUrl")}</Button>
            </label>
          )}
          <ul>
            {(bundle?.links || []).map((link: any) => (
              <li key={link._id}>
                {link.mode === "read" ? t("app.modeRead") : t("app.modeSubmit")} · {link.revokedAt ? t("app.off") : t("app.on")}
                {link.expiresAt ? ` · ${formatFullDateTime(link.expiresAt)}` : ""}
                {!link.revokedAt && (
                  <button type="button" onClick={() => run(() => altAppClient.revokePublicLink(formId, link._id), t("app.linkRevoked"))}>{t("app.revoke")}</button>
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

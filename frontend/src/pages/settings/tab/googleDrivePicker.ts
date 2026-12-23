/**
 * 구글 파일 고르기 창(Google Picker). 사용자가 고른 파일에만 이 앱의 drive.file 권한이 생긴다.
 * 스크립트는 처음 열 때 한 번만 불러온다.
 */
import i18n from "i18n";
import { TGoogleDrivePicker } from "types/alterConnections";

const SCRIPT_ID = "googlePickerScript";
const SCRIPT_SRC = "https://apis.google.com/js/api.js";
/** Alter가 읽을 수 있는 형식만 창에 보인다(서버의 isReadableDriveType과 맞춘다). */
const READABLE_TYPES = [
  "application/vnd.google-apps.document",
  "application/vnd.google-apps.spreadsheet",
  "application/vnd.google-apps.presentation",
  "text/plain",
  "text/csv",
  "text/markdown",
  "text/html",
  "application/json",
].join(",");

let loading: Promise<void> | null = null;

const loadPickerLibrary = (): Promise<void> => {
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const ready = () => {
      const gapi = (window as any).gapi;
      if (!gapi?.load) {
        reject(new Error(i18n.t("settings:conn.picker.loadFailed")));
        return;
      }
      gapi.load("picker", { callback: () => resolve(), onerror: () => reject(new Error(i18n.t("settings:conn.picker.loadFailed"))) });
    };
    if ((window as any).gapi?.load) {
      ready();
      return;
    }
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = ready;
    script.onerror = () => reject(new Error(i18n.t("settings:conn.picker.loadFailed")));
    document.body.appendChild(script);
  }).catch((err) => {
    loading = null;
    document.getElementById(SCRIPT_ID)?.remove();
    throw err;
  });
  return loading;
};

/** 창을 열고 고른 파일 id를 돌려준다. 닫으면 빈 배열. */
export const pickGoogleDriveFiles = async (session: TGoogleDrivePicker, maxItems: number): Promise<string[]> => {
  await loadPickerLibrary();
  const picker = (window as any).google?.picker;
  if (!picker) throw new Error(i18n.t("settings:conn.picker.loadFailed"));
  return new Promise<string[]>((resolve) => {
    const view = new picker.DocsView(picker.ViewId.DOCS)
      .setMimeTypes(READABLE_TYPES)
      .setIncludeFolders(false)
      .setSelectFolderEnabled(false);
    const built = new picker.PickerBuilder()
      .addView(view)
      .enableFeature(picker.Feature.MULTISELECT_ENABLED)
      .setMaxItems(Math.max(1, maxItems))
      .setOAuthToken(session.accessToken)
      .setDeveloperKey(session.apiKey)
      .setAppId(session.appId)
      .setLocale(i18n.language)
      .setTitle(i18n.t("settings:conn.picker.title"))
      .setCallback((data: any) => {
        const action = data?.[picker.Response.ACTION];
        if (action === picker.Action.PICKED) {
          const docs = (data[picker.Response.DOCUMENTS] || []) as any[];
          resolve(docs.map((doc) => String(doc[picker.Document.ID] || "")).filter(Boolean));
        } else if (action === picker.Action.CANCEL) {
          resolve([]);
        }
      })
      .build();
    built.setVisible(true);
  });
};

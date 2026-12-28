import { fileNameOf } from "components/editorModes/fileName";
import { flatHtml } from "components/sitePage/markdownSite";
import { siteDraft } from "components/sitePage/sitePage";
import i18n from "i18n";
import { makeHwp, openHwp } from "./hwpPages";

export const HWP_TYPE = "application/vnd.hancom.hwp";
export const isHwpName = (name: string): boolean => /\.hwpx?$/i.test(name);

/** 화면에 연 한글 문서. 파일이 아직 없으면 draft(그림이 담긴 글)로 새로 만든다. */
export type THwpFile = { readonly bytes?: Uint8Array; readonly text: string; readonly draft?: string };

/** ZIP이면 hwpx다. 저장한 파일은 연 파일의 형식 그대로다. */
const extensionOf = (bytes?: Uint8Array) => (!bytes || (bytes[0] === 0x50 && bytes[1] === 0x4b) ? "hwpx" : "hwp");

/** 엔진은 제목 태그를 모양으로 옮기지 않아 크기와 굵기를 적어 준다 */
const HEADING_PT = [20, 16, 13, 12, 11, 11];
const styled = (html: string) =>
  html.replace(/<h([1-6])>([\s\S]*?)<\/h\1>/g, (_all, level: string, text: string) => `<p style="font-size:${HEADING_PT[Number(level) - 1]}pt"><b>${text}</b></p>`);

export const hwpBytes = async ({ bytes, draft }: THwpFile): Promise<Uint8Array> => bytes ?? makeHwp(draft?.trim() ? styled(flatHtml(draft)) : "");

export const hwpFromBytes = async (buffer: ArrayBuffer): Promise<THwpFile> => {
  const bytes = new Uint8Array(buffer);
  const { text, close } = await openHwp(bytes);
  close();
  return { bytes, text };
};

/** 다른 모드로 옮길 글. 표와 그림도 함께 간다. */
export const hwpDraft = async (file: THwpFile): Promise<string> => {
  if (!file.bytes) return file.draft ?? "";
  const { html, close } = await openHwp(file.bytes);
  try {
    return siteDraft(await html());
  } finally {
    close();
  }
};

export const hwpName = (title: string, bytes?: Uint8Array) => fileNameOf(title, i18n.t("editor:mode.hwp"), extensionOf(bytes));

export const hwpToFile = async (file: THwpFile, title: string): Promise<File> => {
  const bytes = await hwpBytes(file);
  return new File([bytes], hwpName(title, bytes), { type: HWP_TYPE });
};

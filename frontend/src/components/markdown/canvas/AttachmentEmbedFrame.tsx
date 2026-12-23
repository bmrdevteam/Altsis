import i18n from "i18n";
import { lockEmbedDoc } from "./sandboxCsp";

/**
 * 글에 붙인 HTML 임베드(코드 또는 주소)를 미리 보는 창. 글 화면과 블로그 보기가 같이 쓴다.
 * 코드 임베드는 글 속 html-app과 같은 막는 규칙(sandboxCsp.ts)을 달고 그린다.
 */
export const AttachmentEmbedFrame = ({ embed }: { embed: { embedType?: "code" | "url"; htmlContent?: string; url: string } }) => (
  <iframe
    sandbox="allow-scripts"
    style={{ flex: 1, width: "100%", border: "none", backgroundColor: "#fff" }}
    srcDoc={embed.embedType === "code" && embed.htmlContent ? lockEmbedDoc(embed.htmlContent) : undefined}
    src={embed.embedType === "url" ? embed.url : undefined}
    title={i18n.t("editor:canvas.embedPreview")}
  />
);

export default AttachmentEmbedFrame;

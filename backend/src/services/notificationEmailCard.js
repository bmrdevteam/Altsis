/**
 * 알림 메일의 틀: 제목 + 글 본문 + 표로 짠 HTML 카드.
 * 틀의 고정 문구(학교·보드·양식, 「앱에서 열기」, 꼬리말)는 받는 사람의 언어로 사전(notices/chrome.js)에서 찾는다.
 * 한국어 출력은 옮기기 전과 같은 바이트다(tests/services/deliveryLocale.test.js).
 * @namespace Services.NotificationEmailCard
 */
import { chromeText } from "../notices/chrome.js";
import { DEFAULT_LOCALE } from "../utils/locale.js";

export const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const trimLabel = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * School / board / form labels for the email card (omit empty).
 * @param {{ schoolName?: string, boardName?: string, formTitle?: string }|null|undefined} context
 * @param {"ko"|"en"} [locale] - 이름표의 언어(받는 사람)
 * @returns {{ label: string, value: string }[]}
 */
export const normalizeEmailContext = (context, locale = DEFAULT_LOCALE) => {
  if (!context || typeof context !== "object") return [];
  const rows = [
    { label: chromeText(locale, "mail.school"), value: trimLabel(context.schoolName) },
    { label: chromeText(locale, "mail.board"), value: trimLabel(context.boardName) },
    { label: chromeText(locale, "mail.form"), value: trimLabel(context.formTitle) },
  ];
  return rows.filter((row) => row.value);
};

/**
 * @param {{ schoolName?: string, boardName?: string, formTitle?: string }|null|undefined} context
 * @returns {string}
 */
export const formatEmailContextLine = (context) =>
  normalizeEmailContext(context)
    .map((row) => row.value)
    .join(" · ");

/**
 * Subject + text fallback + table-based HTML card.
 * `locale`은 받는 사람의 언어다. 틀의 고정 문구만 그 언어로 바꾼다(제목·설명·분류는 받은 글 그대로).
 * @returns {{ subject: string, text: string, html: string }}
 */
export const buildNotificationEmail = ({
  title,
  description = "",
  url = "",
  category = "",
  context,
  locale = DEFAULT_LOCALE,
} = {}) => {
  const noticeLabel = chromeText(locale, "mail.notice");
  const subject = String(title || noticeLabel).trim() || noticeLabel;
  const desc = typeof description === "string" ? description.trim() : "";
  const contextRows = normalizeEmailContext(context, locale);
  const textLines = [subject];
  if (contextRows.length) {
    textLines.push("");
    for (const row of contextRows) {
      textLines.push(`${row.label}: ${row.value}`);
    }
  }
  if (desc) textLines.push("", desc);
  if (url) textLines.push("", url);

  const badge = escapeHtml(category || noticeLabel);
  const safeTitle = escapeHtml(subject);
  const safeDesc = desc
    ? escapeHtml(desc).replace(/\n/g, "<br>")
    : "";
  const safeUrl = escapeHtml(url);
  const contextHtml = contextRows.length
    ? `<tr><td style="padding:10px 28px 0;">
        <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:13px;line-height:20px;">
          ${contextRows
            .map(
              (row) =>
                `<tr>
            <td style="padding:2px 12px 2px 0;white-space:nowrap;color:#9ca3af;">${escapeHtml(row.label)}</td>
            <td style="padding:2px 0;color:#374151;">${escapeHtml(row.value)}</td>
          </tr>`
            )
            .join("")}
        </table>
      </td></tr>`
    : "";
  const button = url
    ? `<tr><td style="padding:24px 28px 8px;">
        <a href="${safeUrl}" style="display:inline-block;background:#1f4fd3;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:6px;">${escapeHtml(chromeText(locale, "mail.open"))}</a>
      </td></tr>
      <tr><td style="padding:0 28px 8px;font-size:12px;line-height:18px;color:#6b7280;word-break:break-all;">${safeUrl}</td></tr>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="${locale}">
<body style="margin:0;padding:0;background:#f3f4f6;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background:#1f4fd3;color:#ffffff;font-size:12px;font-weight:600;letter-spacing:0.02em;padding:10px 28px;">${badge}</td>
          </tr>
          <tr>
            <td style="padding:22px 28px 0;font-size:20px;line-height:28px;font-weight:700;color:#111827;">${safeTitle}</td>
          </tr>
          ${contextHtml}
          ${
            safeDesc
              ? `<tr><td style="padding:12px 28px 0;font-size:14px;line-height:22px;color:#374151;">${safeDesc}</td></tr>`
              : ""
          }
          ${button}
          <tr>
            <td style="padding:20px 28px 24px;font-size:12px;line-height:18px;color:#9ca3af;">${escapeHtml(chromeText(locale, "mail.footer"))}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text: textLines.join("\n"), html };
};

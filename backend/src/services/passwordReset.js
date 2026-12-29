/**
 * 이메일로 비밀번호 다시 정하기(#2363).
 *
 * 규칙
 * - 요청 응답은 계정이 있든 없든 같다(아이디가 있는지 드러내지 않는다). 메일은 조건이 맞을 때만 나간다.
 * - 링크의 토큰은 한 번만 쓸 수 있고 30분 뒤 만료된다. 저장소에는 토큰의 해시만 둔다.
 * - 같은 계정에는 1분에 한 통만 보낸다.
 * - 새 비밀번호를 정하면 인증 버전을 올려 열려 있던 로그인을 모두 끊고(utils/authVersion.js), AI 앱 연결도 모두 끊는다.
 * - 비활성 계정과 이메일이 없는 계정에는 보내지 않는다. 구글 로그인만 쓰던 계정은 이 링크로 비밀번호를 처음 정할 수 있다.
 *
 * DB·Redis·메일은 주입받는다(시험이 그것들 없이 돈다). 컨트롤러(users.requestPasswordReset·confirmPasswordReset)가 부른다.
 */
import crypto from "crypto";
import { FIELD_INVALID, FIELD_REQUIRED } from "../messages/index.js";
import { validate } from "../utils/validate.js";
import { isCredentialString } from "../utils/password.js";
import { bumpAuthVersion } from "../utils/authVersion.js";
import { DEFAULT_LOCALE, resolveLocale } from "../utils/locale.js";
import { chromeText } from "../notices/chrome.js";

export const RESET_TTL_SECONDS = 30 * 60;
export const RESET_COOLDOWN_SECONDS = 60;
export const RESET_LINK_INVALID = "RESET_LINK_INVALID";

const TOKEN = /^[0-9a-f]{64}$/;

const hashToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");

/** 저장소 키. 토큰 원문은 저장하지 않는다. */
export const resetKey = (academyId, token) => `pwreset/${academyId}/${hashToken(token)}`;
export const cooldownKey = (academyId, userObjectId) => `pwreset-wait/${academyId}/${userObjectId}`;

export const newResetToken = () => crypto.randomBytes(32).toString("hex");

/** 메일에 넣을 주소. origin은 화면 주소(process.env.URL). */
export const resetLink = (origin, academyId, token) =>
  `${String(origin).replace(/\/$/, "")}/${encodeURIComponent(academyId)}/reset-password?token=${token}`;

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** @param {{ academyName?: string, userName?: string, link: string, locale?: "ko"|"en" }} input - locale은 받는 사람의 언어 */
export const buildResetEmail = ({ academyName, userName, link, locale = DEFAULT_LOCALE }) => {
  const title = chromeText(locale, "reset.subject", { academyName: academyName || "Altsis" });
  const lines = [
    chromeText(locale, "reset.intro", { userName: userName || "" }),
    link,
    chromeText(locale, "reset.note"),
  ];
  return {
    subject: title,
    text: lines.join("\n\n"),
    html: `<p>${escapeHtml(lines[0])}</p><p><a href="${escapeHtml(link)}">${escapeHtml(chromeText(locale, "reset.link"))}</a></p><p>${escapeHtml(lines[2])}</p>`,
  };
};

/**
 * 재설정 메일 요청. 보냈는지와 보내지 않은 까닭을 돌려주지만, 컨트롤러는 어느 경우든 같은 응답을 보낸다.
 *
 * @param {{
 *   academyId: string, userId: unknown, origin: string|null,
 *   findUser: (userId: string) => Promise<{ _id: unknown, userName?: string, email?: string, isActive?: boolean, locale?: string }|null>,
 *   findMailer: () => Promise<{ academyName?: string, academy?: { i18nEnabled?: boolean, defaultLocale?: string }, send: (mail: object) => Promise<void> }|null>,
 *   store: { putIfAbsent: (key: string, value: string, ttl: number) => Promise<boolean>, put: (key: string, value: string, ttl: number) => Promise<void> },
 *   makeToken?: () => string,
 * }} input
 * @returns {Promise<{ sent: true } | { sent: false, reason: string }>}
 */
export async function requestPasswordReset({
  academyId,
  userId,
  origin,
  findUser,
  findMailer,
  store,
  makeToken = newResetToken,
}) {
  if (!isCredentialString(userId)) return { sent: false, reason: "BAD_INPUT" };
  if (!origin) return { sent: false, reason: "NO_ORIGIN" };
  const user = await findUser(userId);
  if (!user) return { sent: false, reason: "NO_USER" };
  if (user.isActive === false) return { sent: false, reason: "INACTIVE" };
  if (!user.email) return { sent: false, reason: "NO_EMAIL" };
  const mailer = await findMailer();
  if (!mailer) return { sent: false, reason: "NO_MAILER" };
  if (!(await store.putIfAbsent(cooldownKey(academyId, user._id), "1", RESET_COOLDOWN_SECONDS))) {
    return { sent: false, reason: "COOLDOWN" };
  }

  const token = makeToken();
  await store.put(resetKey(academyId, token), String(user._id), RESET_TTL_SECONDS);
  await mailer.send({
    to: user.email,
    ...buildResetEmail({
      academyName: mailer.academyName,
      userName: user.userName,
      link: resetLink(origin, academyId, token),
      // 찾은 사용자의 언어로(학원 스위치가 꺼져 있으면 한국어).
      locale: resolveLocale({ user, academy: mailer.academy }),
    }),
  });
  return { sent: true };
}

const refuse = (status, message) => ({ ok: false, status, message });

/**
 * 링크의 토큰으로 새 비밀번호를 정한다.
 *
 * @param {{
 *   academyId: string, token: unknown, password: unknown,
 *   store: { take: (key: string) => Promise<string|null> },
 *   findUserWithPassword: (userObjectId: string) => Promise<any>,
 *   endConnections: (user: any) => Promise<unknown>,
 * }} input
 * @returns {Promise<{ ok: true } | { ok: false, status: number, message: string }>}
 */
export async function confirmPasswordReset({ academyId, token, password, store, findUserWithPassword, endConnections }) {
  if (password === undefined) return refuse(400, FIELD_REQUIRED("password"));
  // 비밀번호 형식부터 본다. 형식이 틀렸을 때 토큰을 써 버리면 링크를 다시 받아야 한다.
  if (!validate("password", password)) return refuse(400, FIELD_INVALID("password"));
  if (typeof token !== "string" || !TOKEN.test(token)) return refuse(400, RESET_LINK_INVALID);

  const userObjectId = await store.take(resetKey(academyId, token));
  if (!userObjectId) return refuse(400, RESET_LINK_INVALID);

  const user = await findUserWithPassword(userObjectId);
  if (!user || user.isActive === false) return refuse(400, RESET_LINK_INVALID);

  await endConnections(user);
  user.password = password;
  bumpAuthVersion(user);
  await user.save();
  return { ok: true };
}

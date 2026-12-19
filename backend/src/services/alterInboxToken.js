/**
 * 요청 한 건 페이지 주소의 비밀(altsis_irq_<학원>.<64자리 hex>). 만들기·나누기·해시·경로.
 * 요청함 저장소(services/alterInbox.js)와 페이지(services/alterInboxPage.js)가 같이 쓴다. DB를 부르지 않는다.
 */
import crypto from "crypto";
import { openSecret, sealSecret } from "../utils/secretBox.js";
import { publicBase } from "./alterOAuthCore.js";

export const PAGE_TOKEN_PREFIX = "altsis_irq_";
const ACADEMY_RE = /^[a-zA-Z0-9]{2,20}$/;
const SECRET_RE = /^[a-f0-9]{64}$/;

export const hashPageToken = (raw) => crypto.createHash("sha256").update(raw, "utf8").digest("hex");

/** "altsis_irq_<학원>.<64자리 hex>"를 나눈다. 모양이 다르면 null. */
export const parsePageToken = (raw) => {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text.startsWith(PAGE_TOKEN_PREFIX)) return null;
  const rest = text.slice(PAGE_TOKEN_PREFIX.length);
  const dot = rest.indexOf(".");
  if (dot < 0) return null;
  const academyId = rest.slice(0, dot);
  const secret = rest.slice(dot + 1);
  if (!ACADEMY_RE.test(academyId) || !SECRET_RE.test(secret)) return null;
  return { academyId, token: text };
};

/** 새 페이지 주소의 비밀과 저장할 칸(감싼 원문, 해시). */
export const newPageToken = (academyId) => {
  const token = `${PAGE_TOKEN_PREFIX}${academyId}.${crypto.randomBytes(32).toString("hex")}`;
  return { token, stored: { pageToken: sealSecret(token), pageTokenHash: hashPageToken(token) } };
};

export const pagePath = (token) => (token ? `/inbox/${token}` : "");
export const pageUrl = (token) => (token ? `${publicBase()}${pagePath(token)}` : "");

/** 선생님 화면용: 감싼 비밀에서 페이지 경로. */
export const pagePathOf = (doc) => {
  const token = doc?.pageToken ? openSecret(doc.pageToken) : "";
  return parsePageToken(token) ? pagePath(token) : "";
};

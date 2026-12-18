/**
 * 측정 답 잠그기(alter-eval 워크플로). 저장소가 공개라 아티팩트도 누구나 받을 수 있어, 답 원문은 채점하는 쪽이 가진
 * 공개 키로만 잠가 둔다: 무작위 AES-256-GCM 키로 본문을 잠그고, 그 키를 RSA-OAEP(SHA-256)로 공개 키에 잠근다.
 * 여는 쪽은 개인 키로 key를 풀고 iv·tag로 data를 푼다(openUnderKey). 노드 기본 모듈만 쓴다.
 */
import crypto from "node:crypto";

export const sealForKey = (publicKeyPem, text) => {
  const key = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(String(text), "utf8"), cipher.final()]);
  const sealedKey = crypto.publicEncrypt({ key: publicKeyPem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, key);
  return { v: 1, alg: "rsa-oaep-sha256+aes-256-gcm", key: sealedKey.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
};

export const openUnderKey = (privateKeyPem, sealed) => {
  const key = crypto.privateDecrypt({ key: privateKeyPem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(sealed.key, "base64"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(sealed.iv, "base64"));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(sealed.data, "base64")), decipher.final()]).toString("utf8");
};

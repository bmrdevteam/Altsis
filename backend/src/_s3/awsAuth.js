/**
 * S3에 들어갈 때 쓰는 자격. 키가 있으면 그 키를, 없으면 서버(EC2)에 붙인 IAM 역할을 쓴다.
 *
 * - 역할의 자격은 몇 시간마다 AWS가 저절로 바꾸므로 키를 만들거나 바꿀 일이 없다.
 * - 로그도 이 자격으로 S3에 쌓으므로(log/s3LogOptions.js) 여기서 logger를 가져오지 않는다(서로 부르게 된다).
 * - 서명된 주소(getSignedUrl)는 기다리지 않고 만들어서, 자격이 없거나 지났으면 틀린 주소가 나온다.
 *   그래서 서버를 켤 때 한 번 받아 두고(startAwsRole) 끝나기 전에 미리 새로 받는다.
 */
import aws from "aws-sdk";

const REFRESH_MS = 5 * 60 * 1000;

let role = null;

const roleCredentials = () => {
  role ||= new aws.EC2MetadataCredentials({ httpOptions: { timeout: 2000 }, maxRetries: 3 });
  return role;
};

const text = (value) => (typeof value === "string" ? value.trim() : "");

/** aws-sdk 클라이언트에 넣을 자격 칸. */
export const awsAuth = (accessKeyId, secretAccessKey) => {
  const [id, secret] = [text(accessKeyId), text(secretAccessKey)];
  return id && secret ? { accessKeyId: id, secretAccessKey: secret } : { credentials: roleCredentials() };
};

/** 이 서버가 역할을 쓰는가 */
export const usesAwsRole = () => !!role;

/**
 * 역할을 쓰는 서버만 자격을 받아 두고 계속 새로 받는다. 키를 쓰는 서버에서는 아무 일도 하지 않는다.
 * @param {(err: Error) => void} onError 받지 못했을 때. 서버는 멈추지 않고 5분마다 다시 해 본다
 */
export const startAwsRole = async (onError) => {
  if (!role) return;
  const refresh = () => role.refreshPromise().catch(onError);
  await refresh();
  setInterval(refresh, REFRESH_MS).unref();
};

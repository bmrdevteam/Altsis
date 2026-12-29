/**
 * AWS가 남기는 접근 기록 한 줄을 읽는다. 데이터베이스와 S3를 모르고, 글자를 받아 사용량 한 줄을 돌려준다.
 *
 * 줄에는 IP 주소와 공유 링크의 비밀 글자가 들어 있다. 여기서 나가는 값은 날짜, 학원, 분류, 크기뿐이다.
 */
import { visitorKey } from "../../constants/bots.js";
import { splitPublicToken } from "../altAppToken.js";

const decode = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // 잘린 %는 그대로 둔다
  }
};

/* ── 접속: CloudFront 표준 기록(W3C) ── */

/** 로그인 없이 열리는 문서. 검색 봇은 화면을 거치지 않고 이 주소를 바로 읽는다. */
const PUBLIC_DOCUMENT = /^\/api\/(?:sites\/([^/]+)\/page(?:\/|$)|shares\/open\/([^/]+)\/)/;
const FILE_NAME = /\.[a-z0-9]{1,8}$/i;

/** 주소에 보이는 학원 아이디. 없는 학원일 수 있으니 부르는 쪽이 확인한다. */
export const academyInPath = (path) => {
  const document = PUBLIC_DOCUMENT.exec(path);
  if (document) return document[1] || document[2];
  const [first = "", second = "", third = ""] = path.split("/").slice(1).map(decode);
  if (first === "sites") return second;
  if (first === "share") return third ? second : splitPublicToken(second)?.academyId || "";
  if (first === "apps" && second === "p") return splitPublicToken(third)?.academyId || "";
  return first;
};

/** 딸린 파일(그림, 코드). 공유 링크의 비밀 글자는 점 뒤가 64자라 파일 이름으로 보이지 않는다. */
const isAsset = (path) => path !== "/index.html" && FILE_NAME.test(path);

/** 화면을 새로 연 것인가. 화면이 스스로 부르는 자료와 딸린 파일은 한 번 연 것에 들어 있어 세지 않는다. */
const isVisit = ({ method, path, referer }) => {
  if (method !== "GET") return false;
  if (PUBLIC_DOCUMENT.test(path)) return !referer; // 화면이 부른 것에는 앞 주소가 있다
  return !path.startsWith("/api/") && !isAsset(path);
};

/**
 * 파일 하나를 읽는 함수를 만든다. 칸의 순서는 파일마다 `#Fields:` 줄이 알려 준다.
 * @returns {(line: string) => { date: string, academyId: string, key: string, bytes: number } | null}
 */
export const visitReader = () => {
  let fields = [];
  return (line) => {
    if (line.startsWith("#Fields:")) fields = line.slice("#Fields:".length).trim().split(/\s+/);
    if (!line || line.startsWith("#")) return null;
    const values = line.split(line.includes("\t") ? "\t" : " ");
    const of = (name) => {
      const value = values[fields.indexOf(name)];
      return !value || value === "-" ? "" : value;
    };
    const path = of("cs-uri-stem");
    const date = of("date");
    if (!date || !isVisit({ method: of("cs-method"), path, referer: of("cs(Referer)") })) return null;
    return { date, academyId: academyInPath(path), key: visitorKey(decode(of("cs(User-Agent)"))), bytes: Number(of("sc-bytes")) || 0 };
  };
};

/* ── 파일: S3 서버 접근 기록 ── */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/**
 * 시각, 한 일, 키, 보낸 크기, 인증 방법. 앞 주소와 프로그램 이름 안에는 따옴표가 그대로 들어올 수 있어 마지막 따옴표 뒤에서 센다.
 * https://docs.aws.amazon.com/AmazonS3/latest/userguide/LogFormat.html
 */
const S3_LINE = /^\S+ \S+ \[(\d+)\/(\w+)\/(\d+):[^\]]*\] \S+ \S+ \S+ (\S+) (\S+) "[^"]*" \S+ \S+ (\S+) .*" \S+ \S+ \S+ \S+ (\S+)/;

/**
 * 사람이 받은 파일 한 번. 서버가 스스로 읽은 것(AuthHeader)은 밖으로 나가지 않아 세지 않는다.
 * @returns {{ date: string, path: string, bytes: number } | null} path는 S3 키
 */
export const readFileLine = (line) => {
  const [, day, month, year, operation, key, sent, auth] = S3_LINE.exec(line) || [];
  const bytes = Number(sent) || 0;
  if (operation !== "REST.GET.OBJECT" || auth === "AuthHeader" || !bytes) return null;
  const at = String(MONTHS.indexOf(month) + 1).padStart(2, "0");
  return { date: `${year}-${at}-${day}`, path: decode(key), bytes };
};

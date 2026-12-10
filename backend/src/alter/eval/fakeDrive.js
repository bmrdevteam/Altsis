/**
 * 평가 전용 가짜 구글 드라이브. 시나리오에 글(text)이 있는 파일은 구글 대신 그 글을 돌려준다.
 * 파일 정보와 파일 글 요청만 가로채고, 나머지 요청(모델 호출 등)은 그대로 보낸다.
 * 파일 id는 seedScenarioFacts가 만드는 evalDriveFile0000 꼴이다.
 */

const DRIVE_FILE_RE = /^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/(evalDriveFile\d{4})(\/export)?\?/;

export const evalDriveFileId = (index) => `evalDriveFile${String(index).padStart(4, "0")}`;

const json = (body) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

/** 가로채기를 켜고, 되돌리는 함수를 돌려준다. 글이 있는 파일이 없으면 아무것도 바꾸지 않는다. */
export const installFakeDrive = (files = []) => {
  const byId = new Map((files || []).map((file, i) => [evalDriveFileId(i), file]));
  if (![...byId.values()].some((file) => typeof file?.text === "string")) return () => {};
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const href = String(url);
    const hit = DRIVE_FILE_RE.exec(href);
    const file = hit ? byId.get(hit[1]) : null;
    if (!file) return original(url, init);
    if (hit[2] || href.includes("alt=media")) {
      return new Response(String(file.text || ""), { status: 200, headers: { "content-type": "text/plain" } });
    }
    return json({
      id: hit[1],
      name: String(file.name),
      mimeType: String(file.mimeType || "application/vnd.google-apps.document"),
      trashed: false,
    });
  };
  return () => {
    globalThis.fetch = original;
  };
};

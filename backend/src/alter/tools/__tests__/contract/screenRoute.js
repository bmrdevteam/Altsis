/**
 * 계약 시험용: 화면이 부르는 라우트를 미들웨어까지 그대로 돌린다(계획 1단계, 앱 코드는 바꾸지 않음).
 * express Router의 stack에서 경로·메서드가 맞는 라우트를 찾아, 그 라우트에 걸린 함수(isLoggedIn, 학교 관리자 확인,
 * 컨트롤러)를 차례로 부른다. 앞 함수가 응답을 보내면 거기서 멈추므로 403도 화면과 같게 나온다.
 * 세션·로그인은 흉내만 낸다: req.isAuthenticated()는 user가 있으면 true.
 */

const fakeRes = () => {
  const res = { statusCode: 200, body: undefined, sent: false };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.send = (body) => {
    res.body = body;
    res.sent = true;
    return res;
  };
  res.json = res.send;
  res.end = () => {
    res.sent = true;
    return res;
  };
  return res;
};

const findRoute = (router, method, path) => {
  const verb = String(method || "get").toLowerCase();
  for (const layer of router.stack || []) {
    if (!layer.route || !layer.route.methods?.[verb]) continue;
    if (layer.match(path)) return { route: layer.route, params: { ...(layer.params || {}) } };
  }
  return null;
};

/**
 * @param {import("express").Router} router 예: routes/syllabuses.js의 router
 * @param {{ method?: string, path: string, user?: object, academyId: string, query?: object, body?: object }} call
 * @returns {Promise<{ status: number, body: any }>}
 */
export const callScreen = async (router, { method = "get", path, user, academyId, query = {}, body = {} }) => {
  const found = findRoute(router, method, path);
  if (!found) throw new Error(`화면 라우트를 찾지 못함: ${method.toUpperCase()} ${path}`);
  const req = {
    method: method.toUpperCase(),
    path,
    url: path,
    params: found.params,
    query,
    body,
    headers: {},
    user: user ? { ...user, academyId } : undefined,
    isAuthenticated: () => Boolean(user),
  };
  const res = fakeRes();
  const handlers = found.route.stack.filter((layer) => layer.method === undefined || layer.method === method.toLowerCase());
  for (const layer of handlers) {
    if (res.sent) break;
    let advanced = false;
    let failure;
    await layer.handle(req, res, (err) => {
      advanced = true;
      failure = err;
    });
    if (failure) throw failure;
    if (!advanced) break;
  }
  return { status: res.statusCode, body: res.body };
};

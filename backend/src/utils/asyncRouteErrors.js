/**
 * Express 4가 async 핸들러의 거부(reject)를 오류 처리기로 넘기게 한다.
 *
 * Express 4는 핸들러가 돌려준 Promise를 보지 않는다. 그래서 try/catch가 없는 async 핸들러에서
 * 예외가 나면 거부가 아무 데도 잡히지 않고, Node 20은 unhandledRejection으로 프로세스를 끝낸다.
 * 로그인한 사람이 요청 하나로 서버를 끌 수 있었던 원인이다(계정 수정에 배열 값, 2026-12-21 점검).
 * 컨트롤러마다 try/catch를 붙이는 대신 라우터 한 곳(Layer)에서 받아 next(err)로 보낸다.
 * 그러면 /api의 apiErrorJson이 JSON 오류로 끝낸다. Express 5는 이 일을 스스로 한다.
 */
import Layer from "express/lib/router/layer.js";

const INSTALLED = Symbol.for("altsis.asyncRouteErrors");

/** 거부 이유가 Error가 아니어도(undefined, 글자) next가 '정상 진행'으로 읽지 않게 Error로 바꾼다. */
const asError = (reason) =>
  reason instanceof Error ? reason : new Error(`rejected: ${String(reason)}`);

/** 핸들러가 Promise를 돌려주면, 그 거부를 next로 보낸다. */
const forwardRejection = (returned, next) => {
  if (returned && typeof returned.then === "function") {
    returned.then(undefined, (reason) => next(asError(reason)));
  }
};

/**
 * Layer의 두 실행 함수를 바꾼다. 동작은 Express 4.21 원본과 같고, 돌려준 Promise만 더 본다.
 * @param {Function} [LayerClass] 시험용. 기본은 express의 Layer.
 */
export function installAsyncRouteErrors(LayerClass = Layer) {
  const proto = LayerClass.prototype;
  if (proto[INSTALLED]) return;

  proto.handle_request = function handle(req, res, next) {
    const fn = this.handle;
    if (fn.length > 3) return next();
    try {
      forwardRejection(fn(req, res, next), next);
    } catch (err) {
      next(err);
    }
  };

  proto.handle_error = function handle_error(error, req, res, next) {
    const fn = this.handle;
    if (fn.length !== 4) return next(error);
    try {
      forwardRejection(fn(error, req, res, next), next);
    } catch (err) {
      next(err);
    }
  };

  proto[INSTALLED] = true;
}

installAsyncRouteErrors();

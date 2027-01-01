import passport from "passport";
import { Strategy as CustomStrategy } from "passport-custom";
import { Academy, User } from "../models/index.js";
import { hasAcademyConnection } from "../_database/mongodb/index.js";
import { createLocalLogin } from "../services/localLogin.js";
import { loginAttempts } from "../services/loginAttemptStore.js";
import { logger } from "../log/logger.js";

const loginLocal = createLocalLogin({
  findAcademy: (academyId) => Academy.findOne({ academyId }),
  hasAcademyDb: hasAcademyConnection,
  findUserWithPassword: (academyId, userId) =>
    User(academyId).findOne({ userId }).select("+password"),
  attempts: loginAttempts,
});

const local2 = () => {
  passport.use(
    "local2",
    new CustomStrategy(async function (req, done) {
      try {
        const { user, academyId } = await loginLocal(req.body, { device: req.loginDevice });
        return done(null, user, academyId);
      } catch (err) {
        if (!err?.isLoginFailure) {
          // DB 오류 등 예상하지 못한 실패. 내부 메시지는 응답에 싣지 않는다.
          logger.error(`local login failed: ${err?.message || err}`);
          return done(new Error("LOGIN_FAILED"), null, null);
        }
        return done(err, null, null);
      }
    })
  );
};

export { local2 };

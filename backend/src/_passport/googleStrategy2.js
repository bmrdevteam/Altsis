import passport from "passport";
import { Strategy as CustomStrategy } from "passport-custom";
import { Academy, User } from "../models/index.js";
import { hasAcademyConnection } from "../_database/mongodb/index.js";
import { getPayload } from "../utils/payload.js";
import { createGoogleLogin } from "../services/googleLogin.js";
import { logger } from "../log/logger.js";

const loginGoogle = createGoogleLogin({
  findAcademy: (academyId) => Academy.findOne({ academyId }),
  hasAcademyDb: hasAcademyConnection,
  verifyCredential: getPayload,
  findUserByGoogleEmail: (academyId, email) =>
    User(academyId).findOne({ "snsId.google": email }).select("+snsId"),
});

const google2 = () => {
  passport.use(
    "google2",
    new CustomStrategy(async function (req, done) {
      try {
        const { user, academyId } = await loginGoogle(req.body);
        return done(null, user, academyId);
      } catch (err) {
        if (!err?.isLoginFailure) {
          // DB 오류 등 예상하지 못한 실패. 내부 메시지는 응답에 싣지 않는다.
          logger.error(`google login failed: ${err?.message || err}`);
          return done(new Error("LOGIN_FAILED"), null, null);
        }
        return done(err, null, null);
      }
    })
  );
};

export { google2 };

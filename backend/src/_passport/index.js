import passport from "passport";
import { local2 } from "./localStrategy2.js";
import { google2 } from "./googleStrategy2.js";
import { restoreSessionAccount } from "../services/accountAccess.js";
import { authVersionOf } from "../utils/authVersion.js";

const config = () => {
  passport.serializeUser(({ user, academyId }, done) => {
    done(null, { _id: user._id, academyId, authVersion: authVersionOf(user) });
  });

  // 더 접속할 수 없는 계정·학원의 세션은 다음 요청에서 끝난다(services/accountAccess.js).
  passport.deserializeUser((stamp, done) => {
    restoreSessionAccount(stamp).then((user) => done(null, user || false), done);
  });

  local2();
  google2();
};

export { config };

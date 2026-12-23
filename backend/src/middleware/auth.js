import { conn } from "../_database/mongodb/index.js";
import { client } from "../_database/redis/index.js";
import { LOGIN_REQUIRED, PERMISSION_DENIED } from "../messages/index.js";
import { hasAnySchoolManagerRole } from "../utils/schoolManager.js";
import { fail } from "../messages/sentences.js";

/** 로그인 확인. 미인증은 401로 보내 권한 없음(403)과 구분한다. 화면은 401을 세션 만료로 본다. */
export const isLoggedIn = (req, res, next) => {
  if (req.isAuthenticated()) {
    next();
  } else {
    res.status(401).send({ code: "UNAUTHENTICATED", message: LOGIN_REQUIRED });
  }
};

export const isNotLoggedIn = (req, res, next) => {
  if (!req.isAuthenticated()) {
    next();
  } else {
    res.status(403).send({ message: PERMISSION_DENIED });
  }
};

export const forceNotLoggedIn = (req, res, next) => {
  if (req.isAuthenticated()) {
    req.logout((err) => {
      if (err) return fail(res, 500, "serverError");
      next();
    });
  } else {
    next();
  }
};

export const isOwner = (req, res, next) => {
  if (req.isAuthenticated() && req.user.auth === "owner") {
    next();
  } else {
    res.status(403).send();
  }
};

export const ownerToAdmin = (req, res, next) => {
  if (req.isAuthenticated() && req.user.auth === "owner") {
    if (!("academyId" in req.params)) {
      return res.status(400).send();
    }
    if (!conn[req.params.academyId]) {
      return res.status(404).send();
    }
    req.user.academyId = req.params.academyId;
    next();
  } else {
    res.status(403).send();
  }
};

export const isAdmin = (req, res, next) => {
  if (req.isAuthenticated() && req.user.auth === "admin") {
    next();
  } else {
    res.status(403).send({ message: PERMISSION_DENIED });
  }
};

// 아카데미 관리자 또는 어느 학교든 학교 관리자 (레거시 manager 포함)
export const isAdManager = (req, res, next) => {
  if (req.isAuthenticated() && hasAnySchoolManagerRole(req.user)) {
    next();
  } else {
    res.status(403).send({ message: PERMISSION_DENIED });
  }
};

// isOwner || isAdmin || isManager
export const isOwAdManager = (req, res, next) => {
  if (
    req.isAuthenticated() &&
    (req.user.auth === "owner" ||
      req.user.auth === "admin" ||
      req.user.auth === "manager")
  ) {
    next();
  } else {
    res.status(403).send({ message: PERMISSION_DENIED });
  }
};


// isOwner || isAdmin
export const isOwAdmin = (req, res, next) => {
  if (
    req.isAuthenticated() &&
    (req.user.auth === "owner" ||
      req.user.auth === "admin")
  ) {
    next();
  } else {
    res.status(403).send({ message: PERMISSION_DENIED });
  }
};

export const isReceivedNotifications = (req, res, next) => {
  if (!req.query.updated) next();
  else {
    client.get(
      `isReceivedNotifications/${req.user.academyId}/${req.query.userId}`,
      (err, value) => {
        if (err) fail(res, 409, "serverError");
        if (value) next();
        else {
          res.status(200).send();
        }
      }
    );
  }
};

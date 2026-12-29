/**
 * User namespace
 * @namespace Models.User
 * @version 2.0.0
 *
 * @description 사용자
 * | Indexes    | Properties        |
 * | :-----     | ----------        |
 * | _id        | UNIQUE            |
 * | userId_1   | UNIQUE            |
 */
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { verifyPassword } from "../utils/password.js";

import { conn } from "../_database/mongodb/index.js";

import { validate } from "../utils/validate.js";

/**
 * @memberof Models.User
 * @typedef TUserSchool
 *
 * @prop {ObjectId} school - ObjectId of school
 * @prop {string} schoolId
 * @prop {string} schoolName
 * @prop {"manager"|"member"} [schoolAuth] - 그 학교의 관리 여부. 없으면 레거시: 계정 auth===manager이면 관리자
 */

/**
 * @memberof Models.User
 * @typedef TSnsId
 *
 * @prop {string?} google - gogole email
 */

/**
 * @memberof Models.User
 * @typedef TUser
 *
 * @prop {ObjectId} _id
 * @prop {string} userId - unique; validate
 * @prop {string} userName - validate
 * @prop {string} password - validate; API로 조회할 수 없다; bcrypt로 해시화되어 저장된다;
 * @prop {"owner"|"admin"|"manager"|"member"} auth="member" - 등급
 * @prop {string?} email - validate
 * @prop {string?} tel - validate
 * @prop {TSnsId?} snsId - 소셜 로그인 계정
 * @prop {TUserSchool[]} schools - 등록된 학교 목록
 * @prop {string?} profile - 프로필 사진 주소
 * @prop {string} academyId
 * @prop {string} academyName
 * @prop {string?} calendar - 개인 캘린더 공유 ID
 * @prop {boolean} isActive=true - 계정 활성 여부. false면 로그인할 수 없고 활성 사용자(과금) 수에서 빠진다
 * @prop {Date?} deactivatedAt - 마지막으로 비활성화한 시각
 * @prop {boolean} isParent=false - 학부모 전용 계정. 허용 목록의 API만 쓴다(services/parentAccess.js). 학기 등록에 따라 맞춰진다
 *
 */
const userSchema = mongoose.Schema(
  {
    userId: {
      type: String,
      unique: true,
      validate: (val) => validate("userId", val),
    },
    userName: {
      type: String,
      validate: (val) => validate("userName", val),
    },
    password: {
      type: String,
      validate: (val) => validate("password", val),
      select: false, //alwasy exclude password in user document
    },
    /** 비밀번호를 바꿀 때마다 1씩 오른다. 이전 값으로 연 세션은 끝난다(utils/authVersion.js). */
    authVersion: { type: Number, default: 0 },
    auth: {
      type: String,
      enum: ["owner", "admin", "manager", "member"],
      default: "member",
    },
    email: {
      type: String,
      validate: (val) => validate("email", val),
    },
    tel: {
      type: String,
      validate: (val) => validate("tel", val),
    },
    snsId: Object,
    schools: [
      mongoose.Schema(
        {
          school: mongoose.Types.ObjectId,
          schoolId: String,
          schoolName: String,
          schoolAuth: {
            type: String,
            enum: ["manager", "member"],
          },
        },
        { _id: false }
      ),
    ],
    profile: String,
    isActive: { type: Boolean, default: true },
    deactivatedAt: { type: Date, default: null },
    isParent: { type: Boolean, default: false },
    /** 화면 언어. 없으면 학원 기본 언어를 따른다 (utils/locale.js) */
    locale: { type: String, enum: ["ko", "en"] },
    academyId: String,
    academyName: String,
    // deprecated
    workspace: {
      type: mongoose.Schema(
        {
          id: String,
          email: String,
          accessToken: String,
          expires: Date,
          refreshToken: String,
          calendars: mongoose.Schema(
            {
              items: [Object],
            },
            { _id: false }
          ),
        },
        { _id: false }
      ),
    },
  },
  { timestamps: true }
);

userSchema.pre("save", function (next) {
  var user = this;
  if (user.isModified("password")) {
    //비밀번호가 바뀔때만 암호화
    bcrypt.genSalt(parseInt(process.env["saltRounds"]), function (err, salt) {
      if (err) return next(err);
      bcrypt.hash(user.password, salt, function (err, hash) {
        if (err) return next(err);
        user.password = hash;
        next();
      });
    });
  } else {
    next();
  }
});

/**
 * 비밀번호 확인. 예외나 잘못된 입력은 모두 false다(utils/password.js의 verifyPassword).
 * 예전에는 bcrypt 예외 객체를 그대로 돌려줘서, 호출하는 쪽이 이를 참으로 읽고
 * 로그인을 통과시켰다.
 * @returns {Promise<boolean>}
 */
userSchema.methods.comparePassword = function (plainPassword) {
  return verifyPassword(plainPassword, this.password);
};

export const User = (dbName) => {
  return conn[dbName].model("User", userSchema);
};

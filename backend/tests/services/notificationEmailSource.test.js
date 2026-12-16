import {
  buildPlatformSmtpForAcademy,
  extractEmailAddress,
  parseSmtpInput,
  resolveAcademySmtp,
  resolveEmailSmtpSource,
} from "../../src/services/notificationEmail.js";

const ownSmtp = {
  host: "smtp.school.org",
  port: 587,
  secure: false,
  user: "mail@school.org",
  pass: "own-pass",
  from: "학교 <mail@school.org>",
};
const platformSmtp = {
  host: "smtp.altsis.org",
  port: 465,
  secure: true,
  user: "noreply@altsis.org",
  pass: "platform-pass",
  from: "Altsis <noreply@altsis.org>",
};

describe("resolveEmailSmtpSource", () => {
  test("stored choice wins", () => {
    expect(
      resolveEmailSmtpSource({ emailSmtpSource: "platform", emailSmtp: ownSmtp })
    ).toBe("platform");
  });
  test("legacy academies with SMTP keep it, others use the platform", () => {
    expect(resolveEmailSmtpSource({ emailSmtp: ownSmtp })).toBe("academy");
    expect(resolveEmailSmtpSource({})).toBe("platform");
  });
});

describe("resolveAcademySmtp", () => {
  test("academy source sends through the academy server", () => {
    expect(
      resolveAcademySmtp(
        { emailSmtpSource: "academy", emailSmtp: ownSmtp },
        { emailSmtp: platformSmtp }
      )
    ).toEqual({ source: "academy", smtp: ownSmtp });
  });

  test("platform source uses the owner server with the academy name and reply-to", () => {
    const { source, smtp } = resolveAcademySmtp(
      { academyName: "별무리학교", email: "office@byeolmuri.org" },
      { emailSmtp: platformSmtp }
    );
    expect(source).toBe("platform");
    expect(smtp.host).toBe("smtp.altsis.org");
    expect(smtp.from).toBe('"별무리학교" <noreply@altsis.org>');
    expect(smtp.replyTo).toBe("office@byeolmuri.org");
  });

  test("no usable server yields null", () => {
    expect(resolveAcademySmtp({}, { emailSmtp: null }).smtp).toBeNull();
    expect(
      resolveAcademySmtp({ emailSmtpSource: "academy" }, { emailSmtp: platformSmtp })
        .smtp
    ).toBeNull();
  });
});

describe("buildPlatformSmtpForAcademy", () => {
  test("strips header-breaking characters from the academy name", () => {
    const smtp = buildPlatformSmtpForAcademy(
      { academyName: 'Evil"\r\nBcc: x@y.z <a>' },
      platformSmtp
    );
    expect(smtp.from).not.toMatch(/[\r\n]/);
    expect(smtp.from).toBe('"EvilBcc: x@y.z a" <noreply@altsis.org>');
  });

  test("falls back to the SMTP user address and omits invalid reply-to", () => {
    const smtp = buildPlatformSmtpForAcademy(
      { academyName: "학교", email: "not-an-email" },
      { ...platformSmtp, from: "" }
    );
    expect(smtp.from).toBe('"학교" <noreply@altsis.org>');
    expect(smtp.replyTo).toBeUndefined();
  });

  test("extractEmailAddress", () => {
    expect(extractEmailAddress("A <a@b.co>")).toBe("a@b.co");
    expect(extractEmailAddress("a@b.co")).toBe("a@b.co");
    expect(extractEmailAddress("nope")).toBe("");
  });
});

describe("parseSmtpInput", () => {
  test("keeps existing values for blank fields", () => {
    expect(parseSmtpInput({ host: "", pass: "" }, ownSmtp)).toEqual({
      smtp: { ...ownSmtp },
    });
  });

  test("validates port and required fields", () => {
    expect(parseSmtpInput({ host: "h", user: "u", pass: "p", port: 70000 })).toEqual({
      error: "PORT_INVALID",
    });
    expect(parseSmtpInput({ user: "u", pass: "p" })).toEqual({
      error: "HOST_REQUIRED",
    });
    expect(parseSmtpInput({ host: "h", pass: "p" })).toEqual({
      error: "USER_REQUIRED",
    });
    expect(parseSmtpInput({ host: "h", user: "u" })).toEqual({
      error: "PASS_REQUIRED",
    });
  });

  test("defaults from to the account and port to 587", () => {
    expect(parseSmtpInput({ host: "h", user: "u@x.org", pass: "p" })).toEqual({
      smtp: {
        host: "h",
        port: 587,
        secure: false,
        user: "u@x.org",
        pass: "p",
        from: "u@x.org",
      },
    });
  });
});

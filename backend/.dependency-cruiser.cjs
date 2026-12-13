/**
 * Alter dependency boundaries. Current violations live in
 * .dependency-cruiser-known-violations.json and are listed with the
 * migration PR that removes them in src/alter/dependency-baseline.md.
 *
 * @type {import('dependency-cruiser').IConfiguration}
 */
module.exports = {
  forbidden: [
    {
      name: "core-depends-on-nothing",
      comment: "core는 다른 소스 모듈을 부르지 않는다.",
      severity: "error",
      from: { path: "^src/alter/core/" },
      to: { path: "^src/", pathNot: "^src/alter/core/" },
    },
    {
      name: "only-tools-and-policy-touch-domain",
      comment:
        "기존 도메인 services·models·controllers는 tools와 policy만 부른다. services/alter*는 이전이 끝나기 전의 Alter 구현이다.",
      severity: "error",
      from: { path: "^src/alter/", pathNot: "^src/alter/(tools|policy)/" },
      to: {
        path: "^src/(services|models|controllers)/",
        pathNot: "^src/services/alter",
      },
    },
    {
      name: "tools-skills-providers-not-to-agent-or-runners",
      comment: "tools, skills, providers는 agent와 runners를 부르지 않는다.",
      severity: "error",
      from: { path: "^src/alter/(tools|skills|providers)/" },
      to: { path: "^src/alter/(agent|runners)/" },
    },
    {
      name: "tools-not-to-providers",
      comment: "tools는 providers를 부르지 않는다. LLM은 ctx.llm 포트로만.",
      severity: "error",
      from: { path: "^src/alter/tools/" },
      to: { path: "^src/alter/providers/" },
    },
    {
      name: "skills-not-to-providers",
      comment: "skills는 providers와 agent 내부를 부르지 않는다. 실행은 runners/skill이 runAlterAgent로 한다.",
      severity: "error",
      from: { path: "^src/alter/skills/" },
      to: { path: "^src/alter/providers/" },
    },
    {
      name: "providers-not-to-tools",
      comment: "providers는 tools를 부르지 않는다.",
      severity: "error",
      from: { path: "^src/alter/providers/" },
      to: { path: "^src/alter/tools/" },
    },
    {
      name: "domain-not-to-alter",
      comment:
        "controllers와 Alter 밖 services는 alter를 import하지 않는다. 동적 import도 포함한다. services/aiSafety.js, services/seasonAiAccess.js, services/aiAlterPublic.js는 재수출만 하는 공개 경로다.",
      severity: "error",
      from: {
        path: "^src/(controllers|services)/",
        pathNot: "^src/services/(alter|aiSafety\\.js$|seasonAiAccess\\.js$|aiAlterPublic\\.js$)",
      },
      to: { path: "^src/(alter/|services/alter)" },
    },
    {
      name: "draft-kernel-stays-independent",
      comment:
        "초안 스킬 커널(services/aiDrafts/kernel)은 aiSkills.js, 레지스트리, 스킬 파일을 부르지 않는다. 그래야 커널만 따로 시험할 수 있다(#874).",
      severity: "error",
      from: { path: "^src/services/aiDrafts/kernel/" },
      to: { path: "^src/services/(aiSkills\\.js$|aiDrafts/(registry\\.js$|skills/))" },
    },
    {
      name: "draft-registry-depends-on-nothing",
      comment: "초안 스킬 레지스트리는 다른 소스 모듈을 부르지 않는다(#874).",
      severity: "error",
      from: { path: "^src/services/aiDrafts/registry\\.js$" },
      to: { path: "^src/" },
    },
    {
      name: "draft-skills-share-only-kernel",
      comment:
        "초안 스킬 파일끼리는 import하지 않고, 함께 쓸 코드는 커널에 둔다. aiSkills.js와 routes·controllers도 부르지 않는다(#874, 보류 D11).",
      severity: "error",
      from: {
        path: "^src/services/aiDrafts/skills/([^/]+)",
        pathNot: "^src/services/aiDrafts/skills/index\\.js$",
      },
      to: {
        path: "^src/(services/aiSkills\\.js$|services/aiDrafts/skills/|routes/|controllers/)",
        pathNot: "^src/services/aiDrafts/skills/$1(/|$)",
      },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    includeOnly: "^src",
    moduleSystems: ["es6", "cjs", "amd"],
    tsPreCompilationDeps: false,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default"],
      mainFields: ["module", "main"],
    },
  },
};

import { execFile } from "child_process";
import { mkdir, rm, rmdir, writeFile } from "fs/promises";

const probeDir = "src/alter/core";
const probe = `${probeDir}/depProbe.js`;

const cruise = () =>
  new Promise((resolve, reject) => {
    execFile(
      "./node_modules/.bin/depcruise",
      [
        "--config",
        ".dependency-cruiser.cjs",
        "--ignore-known",
        ".dependency-cruiser-known-violations.json",
        "src",
      ],
      { cwd: process.cwd() },
      (err, stdout, stderr) => {
        if (err) {
          err.stdout = stdout;
          err.stderr = stderr;
          reject(err);
          return;
        }
        resolve({ stdout, stderr });
      }
    );
  });

// depcruise를 따로 띄워 저장소 전체를 훑는다(혼자 돌 때 약 3초). 워커 둘이 함께 돌면 jest 기본 5초를 넘길 수 있어
// 이 파일만 넉넉히 준다(2026-12-24: 워커 둘로 바꾼 뒤 가끔 시간 초과로 떨어졌다).
jest.setTimeout(60000);

describe("alter dependency boundaries", () => {
  afterEach(async () => {
    await rm(probe, { force: true });
    await rmdir(probeDir).catch(() => {});
  });

  test("the committed baseline has no new violations", async () => {
    const result = await cruise();
    expect(`${result.stdout}\n${result.stderr}`).not.toMatch(/error [a-z]/);
  });

  test("a core file that imports a domain service fails", async () => {
    await mkdir(probeDir, { recursive: true });
    await writeFile(
      probe,
      'import { maskSensitiveText } from "../../services/aiSafety.js";\nexport const probe = maskSensitiveText;\n'
    );
    await expect(cruise()).rejects.toMatchObject({
      stdout: expect.stringMatching(/core-depends-on-nothing/),
    });
  });
});

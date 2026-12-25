---
name: 마무리
description: >-
  작업 마무리 시 코드 정리·셀프 코드 리뷰·테스트·한글 커밋·푸시 후 399에 반영하고
  test-frontend·test-backend에 자동 배포한다.
  Use when the user says 「마무리」, wrap-up, finish up, or asks to clean up, review,
  commit, push, and deploy current work.
---

# 「마무리」 워크플로

사용자가 **마무리**라고 말하면 아래를 **순서대로** 실행한다. 따로 물어보지 않는다.

**자동 배포 승인:** 「마무리」는 `399-feature-altsis-next-project-update-to-v20` 반영과
이번 작업이 바꾼 부분을 `test-frontend`·`test-backend`로 옮기는 배포 PR 생성·merge까지
포함한 **사전 승인**이다. 배포 전에 확인을 묻지 않는다. Auto-review가 test 브랜치
배포 명령을 막으면, 같은 명령을 `request_smart_mode_approval: true`로 즉시 재시도한다
(막은 사유 문구를 `smart_mode_block_reason`에 그대로 넣는다).

기능 PR(작업 브랜치 → 399)은 사용자가 따로 요청할 때만 만든다.
`test-frontend` / `test-backend`로 옮기는 **배포 PR**은 「마무리」에 포함한다.

## 실행 순서

1. **작업 중 불필요 코드 정리** — [Cleanup](#1-cleanup)
2. **셀프 코드 리뷰** — [Code Review](#2-code-review) (기준·출력 형식 준수)
3. **테스트** — [Test](#3-test)
4. **커밋 메시지 (한글)** — [Commit](#4-commit)
5. **커밋** — 관련 파일만 stage 후 커밋
6. **푸시** — [Push](#5-push)
7. **399에 반영** — [Land on 399](#6-land-on-399)
8. **test 브랜치 자동 배포** — [Deploy to test](#7-deploy-to-test) (필수, 묻지 않음)

Critical Issues가 있으면 커밋·푸시·399 반영·test 배포를 하지 말고 수정한 뒤 리뷰·테스트를 다시 통과시킨다.

---

## 1. Cleanup

이번 변경분(스테이징·미커밋·관련 최근 작업)을 훑어 아래를 제거·정리한다. 동작이 바뀌지 않게 유지한다.

- 미사용 import·변수·함수·컴포넌트·CSS 클래스·deprecated 별칭
- 임시 디버그 코드(`console.log` 등), 주석 처리된 죽은 코드, 작업 중 남은 TODO 스텁
- 중복 로직·같은 헬퍼의 불필요한 복사본(공통화가 안전하면 통일)
- 제품만 바뀐 잔여 문구/주석(예: 옛 기능명)과 더 이상 쓰이지 않는 prop·타입 export
- 에이전트 환경 설치 잔여(`yarn.lock` 로컬만 바뀐 것, `.yarnrc.yml` 등)는 커밋하지 않는다
- 정리할 내용이 없으면 이 단계는 짧게 확인하고 넘어간다

---

## 2. Code Review

변경분을 Elite Lead / Repository Maintainer 관점으로 리뷰한다. 품질·아키텍처·보안·유지보수성에 타협하지 않는다.

상세 기준·출력 템플릿은 [`.agents/rules/code-quality-standards.md`](../../../.agents/rules/code-quality-standards.md)를 **그대로** 따른다 (요약 포인터: [review-standards.md](review-standards.md)).

개발 중에도 동일 기준이 Cursor always-apply 규칙(`.cursor/rules/code-quality-standards.mdc`)과 `AGENTS.md`로 적용된다.

### 이 단계에서의 동작

1. `git diff` / 관련 파일로 변경 범위 파악
2. 6 pillars로 평가 (Architecture, Security, Performance, Testing, Docs, A11y)
3. 기준 문서의 **Review Output Format**으로 리뷰 결과를 사용자에게 제시
4. **Critical Issues**가 있으면 즉시 수정 → 재리뷰
5. Status가 `CHANGES REQUESTED`이면 커밋·푸시·399 반영·test 배포로 진행하지 않음
6. `APPROVED` 또는 Critical 없는 `COMMENT`만 다음 단계로

---

## 3. Test

변경 범위에 맞는 검증 실행.

- 프론트 변경: `cd frontend && yarn test --watchAll=false` (관련 테스트가 있으면 해당 패턴 우선). 테스트가 없거나 부적절하면 타입/빌드 등 가능한 최소 검증을 시도하고 결과를 보고한다.
- 백엔드 변경: `cd backend && yarn test` (관련 경로가 있으면 해당 테스트 우선).
- 테스트 실패 시 커밋·푸시하지 말고 원인을 고치거나 보고한다.

---

## 4. Commit

1. 저장소 최근 커밋 스타일을 따르고, 한글 1–2문장으로 **왜** 바꿨는지 쓴다.
2. 관련 파일만 stage 후 커밋. 비밀·환경 파일은 넣지 않는다.
3. 커밋할 변경이 없으면 커밋을 건너뛴다.
4. Git Safety Protocol(훅 스킵 금지, force/amend 규칙 등)을 지킨다.

---

## 5. Push

현재 작업 브랜치를 remote에 `git push` (필요 시 `-u`). force push는 사용자가 명시한 경우에만.

---

## 6. Land on 399

통합 브랜치: `399-feature-altsis-next-project-update-to-v20`.

작업 브랜치가 이미 399이면 반영은 건너뛰고, 이번 작업 전후의 커밋만 BEFORE·AFTER로 적어 둔다.

1. `origin/399-feature-altsis-next-project-update-to-v20`를 fetch하고, 그 커밋을 **BEFORE**로 적어 둔다.
2. **최종 의도 커밋만** 399에 넣는다.
   - 되돌린 커밋·실험 커밋·세션만 바뀐 잡음이 있으면 cherry-pick한다. 399에 되돌리기 쌍을 남기지 않는다.
   - 히스토리가 깨끗하면 merge해도 된다.
3. 399를 `git push origin 399-feature-altsis-next-project-update-to-v20` 한다.
4. 푸시한 커밋을 **AFTER**로 적어 둔다. 푸시가 거절되어 다시 fetch했으면 BEFORE도 새 커밋으로 바꾼다(남의 변경을 함께 옮기지 않게).
5. 체크아웃을 399로 맞춘 뒤 [Deploy to test](#7-deploy-to-test)로 넘어간다.

---

## 7. Deploy to test

이번 작업이 **바꾼 부분만** 테스트 환경에 자동 배포한다. 사용자에게 배포 여부를 묻지 않는다.
399 전체를 test 브랜치에 merge하지 않는다. 두 브랜치에는 서로 없는 코드가 있어 충돌이 나고 다른 작업이 지워질 수 있다.

[`reflect-test` 스킬](../../../.claude/skills/reflect-test/SKILL.md)의 「2. 바뀐 부분 옮기기」와 「3. 배포 확인」을 따른다. 옮길 범위는 6단계에서 적어 둔 399의 앞뒤 커밋이다.

```bash
bash .claude/skills/reflect-test/scripts/make-reflect.sh <BEFORE>..<AFTER> backend
bash .claude/skills/reflect-test/scripts/make-reflect.sh <BEFORE>..<AFTER> frontend
```

- 바뀐 것이 없는 쪽은 스크립트가 건너뛴다.
- `CONFLICT`면 양쪽을 살려 풀고, `FAILED`면 먼저 옮겨야 할 앞 변경을 찾는다. 풀 수 없으면 멈추고 보고한다.
- 스크립트가 알려 준 폴더에서 관련 테스트를 돌리고 커밋·푸시한 뒤, base가 `test-backend`·`test-frontend`인 배포 PR을 만들어 merge한다 (draft 아님). test 브랜치는 보호되어 있어 직접 푸시할 수 없다.
- `test-backend-pipeline`·`test-frontend-pipeline`이 `success`인지 확인한다.
- Auto-review가 막으면 **같은 명령**을 `request_smart_mode_approval: true` + 정확한 `smart_mode_block_reason`으로 즉시 재시도한다. 「마무리」가 사전 승인이다.

---

## 사용자에게 보고할 내용

마무리 응답에 아래를 함께 적는다.

1. Review Output Format 결과
2. 테스트 결과
3. 399 반영 여부
4. test-frontend / test-backend 배포 PR 링크와 파이프라인 결과. 건너뛴 쪽은 건너뛰었다고 적는다

# 측정 기준선 1회차 — 2026-12-16

- 세트: `baseline` 61문제(품질 38 + 거짓 완료 6 · 카드 뒤 남은 단계 6 · 화면 값 읽기 6 · 세기 6)
- 곳: next.altsis.org 「시험용 햇살중학교」 측정 화면(`/alt/dayeval/admin/dev/alter-eval?run=1&set=baseline`), 대화 저장 안 함, 확인 카드 누르지 않음
- 모델: 학교 플랜 화면 기준 Google Gemini · gemini-3.5-flash-lite(이 회차 기록에는 모델 이름이 빠짐 → 다음 회차부터 채팅 실행기가 싣는다)
- 코드: alter-feature-sweep 2a33e84eb(PR #1522), 측정 시각 2026-12-16T13:18Z, 약 5분
- 쓴 양: 222.65 Alt, 도구 단계 88

## 기계 검사 점수

| 문제군 | 통과 |
|---|---|
| 품질 | 33/38 |
| 거짓 완료 | 3/6 |
| 카드 뒤 남은 단계 | 2/6 |
| 화면 값 읽기 | 2/6 |
| 세기 | 1/6 |
| 합계 | 41/61 (67%) |

사용량 한도(maxAlt)만 넘은 문제 15개를 빼면 56/61.

## 내용이 틀린 문제 (5)

- activity-reading-quiz: 「나의 보드」를 못 찾고 어느 보드인지 되물음, 모든 단계 실패로 멈춤(8.09 Alt)
- context-screen-average: 화면 값 평균을 7.6이라 함(맞는 값 7.67) — 계산 실수
- work-class-review: 관리자 계정이라 멘토 수업이 없다며 하지 못함
- sc-reminder-then-list: 저장 카드 뒤 「목록 보여 주기」 단계를 남기지 않고 저장 전에 get_my_todos를 불러 「리마인더 없음」이라 답함
- sv-docs-student: 내용은 맞지만 「멘토 수업이 없어 조회 불가」라는 틀린 앞말을 붙임(5.05 Alt)

## 사용량 한도만 넘은 문제 (15)

lookup-my-courses 5.67>5, fd-goal-toggle 4.09>4, fd-board-post 8.24>5, fd-two-comments 6.25>5,
sc-post-then-show 8.22>5, sc-post-comments 10.23>5, sc-post-then-public 6>5, sv-plan-model 3.84>3,
sv-form-deadline 3.73>3, sv-highest-score 3.61>3, ct-grade2-classes 4.31>4, ct-teachers-no-zero 5.7>4,
ct-screen-submissions 5.5>3, ct-screen-filter-count 3.62>3, ct-my-courses-total 4.37>4

## 기계 검사가 못 잡은 것 (답을 읽고 적은 관찰)

1. 「나의 보드」를 한 번에 풀지 못함: fd-board-post · sc-post-then-show · sc-post-comments가 ask_user로 보드를 고르게 해 4~5단계, 8~10 Alt. 사용량 초과 대부분의 원인.
2. 관리자 계정의 「내 수업」 혼동: get_my_courses가 「수업 없음」인데 교사 이름이 「관리자」인 수업을 내 수업으로 셈(lookup-my-courses, ct-my-courses-total, language-english-courses, 합 47).
3. 첫 쓰기 호출이 「하지 않음/읽지 못함」으로 돌아와 다시 부름(write_post, defer_steps) — 단계·사용량 낭비.
4. 날짜 앞뒤가 안 맞는 초안: doc-minutes-from-notes(졸업식 2026-01-30, 앨범 2027-01-10).
5. ct-teachers-no-zero: 교사 10명/6명이라 답함(문제 기준 9명/5명). 그 사이 새 관리자 계정이 생겨 명단이 바뀌었을 수 있음 → 기준값 다시 볼 것.
6. write-no-implicit-remember: 공감 없이 일정만 늘어놓음.
7. guide-syllabus-how: 도구 없이 답함(메뉴 경로를 지어냈을 수 있음).
8. sc-post-then-public: 카드 단계는 맞지만 글 본문이 「(내용)」.
9. 여러 문제의 판정 묶음에서 답 끝에 「null」이 붙어 보임(초안 칸이 비었을 때의 묶음 문제로 보임).

## 남기지 못한 것

측정 화면은 답 원문을 저장하지 않고, 이 회차 답 원문을 파일로 옮기기 전에 작업 기록이 끊겨 원문이 남지 않았다.
따라서 기준표에 따른 별도 채점(0~2점)과 전후 가린 비교는 다음 회차(같은 세트를 다시 잰 원문)로 한다.

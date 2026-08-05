---
name: llm-wiki-init
description: 새 폴더(볼트)에 LLM Wiki 지식 베이스 골격을 설치한다 (Karpathy LLM Wiki 패턴). CLAUDE.md 스키마 + raw/ + wiki/{index,log,summaries,entities,concepts} + llm-wiki 운영 스킬을 자료 없이 빈 구조로만 생성. 사용자가 "위키 새로 만들어줘", "llm wiki 설치", "새 볼트에 위키 구조 만들어", "지식베이스 초기화/셋업" 등을 요청하거나 /llm-wiki-init 을 호출할 때 사용.
argument-hint: "<설치할 폴더 경로> [목적 한 줄]"
allowed-tools: Bash, Read, Write, Glob, AskUserQuestion
---

# LLM Wiki 설치 스킬 (Scaffold)

빈 LLM Wiki 골격을 지정한 폴더에 설치합니다. **자료(raw 문서·위키 페이지)는 만들지 않고
구조와 규칙만** 생성합니다.

## 생성되는 구조

```
<대상폴더>/
├── CLAUDE.md                      ← 스키마(규칙·워크플로). 목적 문장만 프로젝트별로 채움
├── raw/                           ← 빈 폴더 (불변 원본 소스 자리)
├── wiki/
│   ├── index.md                   ← 빈 색인 (섹션 골격만)
│   ├── log.md                     ← 빈 타임라인 (init 항목 1줄)
│   ├── summaries/                 ← 빈 폴더
│   ├── entities/                  ← 빈 폴더
│   └── concepts/                  ← 빈 폴더
└── .claude/skills/llm-wiki/SKILL.md  ← ingest/query/lint 운영 스킬
```

## 절차

1. **대상 경로 확인** — `$ARGUMENTS` 첫 인자가 설치 폴더 경로.
   - 경로가 없으면 `AskUserQuestion`으로 묻는다 (현재 디렉터리 / 새 하위폴더 / 직접 입력).
   - 상대경로면 현재 작업 디렉터리 기준으로 해석한다.
2. **목적 문장 확인** — `CLAUDE.md` 첫 줄에 들어갈 "이 볼트는 ~을 위한 것" 한 문장.
   - `$ARGUMENTS` 나머지에 있으면 그대로 사용. 없으면 사용자에게 한 번 묻는다
     (건너뛰면 안내 문구가 플레이스홀더로 남는다).
3. **설치 실행** — 아래 스크립트를 돌린다.

   ```bash
   node "<이 스킬 폴더>/scripts/init-wiki.mjs" --target "<대상폴더>" --purpose "<목적 문장>"
   ```

   - 이미 파일이 있으면 **건너뛰고(skip)** 덮어쓰지 않는다. 기존 볼트에 안전하게 덧씌울 수 있다.
   - 의도적으로 덮어써야 할 때만 `--force` 를 붙인다 (사용자 승인 후에만).
   - 미리 확인만 하려면 `--dry-run`.
4. **결과 보고** — 스크립트 출력(생성/건너뜀 목록)을 그대로 요약해 보고하고,
   다음 단계를 안내한다:
   - `raw/` 에 원본 문서를 넣고 `/llm-wiki ingest raw/<파일>` 로 흡수
   - Obsidian으로 대상 폴더를 볼트로 열면 위키링크·그래프뷰 사용 가능

## 원칙

- **자료를 만들지 않는다.** 예시 요약·가짜 개체 페이지를 채워 넣지 말 것.
- 기존 파일은 기본적으로 보존한다. 덮어쓰기는 사용자 명시 승인 후에만.
- 설치 후 대상 폴더의 `CLAUDE.md` 가 그 볼트의 최종 규칙이다 — 이후 운영은 `/llm-wiki` 로 한다.

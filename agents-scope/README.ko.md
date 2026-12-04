# Agents Scope

[English](README.md) | **한국어**

[Herdr Tools](../README.ko.md)의 도구입니다.

Herdr 앱의 Agents 목록을 지금 있는 Space의 에이전트로 좁혀 보여 주고, 작업명을 앞에 둡니다. 기본 모습은 그대로입니다. 행, 색, 상태 표시, 정렬 메뉴가 모두 같습니다.

![적용 전과 후](docs/before-after.png)

## 더해지는 것

- **범위 스위치.** Agents 머리줄에 작은 아이콘 두 개가 생기고, 각각 에이전트 수를 보여 줍니다. 왼쪽의 겹친 문서(전체 Space)는 모든 에이전트를 보여 줍니다. 오른쪽의 폴더(지금 Space)는 Spaces에서 고른 Space의 에이전트만 보여 주고, Space를 바꾸면 따라 바뀝니다. 기본값은 지금 Space입니다. 마우스를 올리면 이름이 나옵니다.
- **다른 Space 알림 줄.** 지금 Space를 보는 동안 다른 곳의 에이전트가 나를 기다리거나 일을 끝내면 맨 아래 줄이 알려 줍니다(`● 1 need you  ● 2 done`). 누르면 전체 Space로 바뀝니다. 알릴 것이 없으면 줄은 보이지 않습니다.
- **작업명 먼저.** 행이 `Space · 작업` 대신 `작업 · Space`로 표시되어, 작업명이 잘리지 않습니다. 지금 Space 범위에서는 Space 이름을 아예 뺍니다.
- **Alt+A**와 명령 팔레트 항목(`Agents: this space / all spaces`)으로 두 범위를 오갑니다.

그 밖의 기능(Priority와 Grouped 정렬, 고정, 하위 에이전트 트리, 접힌 사이드바)은 기본 `agents` mod와 똑같이 동작합니다.

## 설치

Herdr 데스크톱 앱이 필요합니다(`agents` mod 0.1.18 기준으로 만들었습니다). 앱 폴더는 `~/.config/herdr-app`입니다(Windows는 `C:\Users\<사용자>\.config\herdr-app`).

**가장 쉬운 방법:** [Tool List](../tool-list/README.ko.md)가 설치되어 있다면 **Tools: list**를 열고 **Get tools**에서 **Install**을 누르면 됩니다. 아래 단계를 대신 해 줍니다. 다만 Herdr 0.1.19 이후에 복사한 레이아웃에서는 아직 Agents 블록을 찾지 못하므로, 그 경우 2번은 직접 해야 합니다. 전부 직접 하려면:

1. 이 폴더의 `mods/agents-scope/`를 `~/.config/herdr-app/mods/`에 복사합니다.
2. main 레이아웃을 복사해 내 것을 만들고, 그 안의 Agents 블록이 이 mod를 가리키게 합니다.

   ```sh
   herdr-app do layout.clone '{"name":"main","as":"main-custom"}'
   ```

   `~/.config/herdr-app/layouts/main-custom.json`에서 Agents 블록을 찾습니다.

   ```json
   "content": { "mod": "sheet-side", "props": { "part": "agents" } }
   ```

   이것을 이 mod로 바꿉니다(`props` 줄은 없앱니다).

   ```json
   "content": { "mod": "agents-scope" }
   ```

   파일에서는 이 블록이 여러 줄에 걸쳐 있습니다. `"part": "agents"`가 있는 블록은 하나뿐입니다. Herdr 0.1.19보다 전에 복사한 레이아웃에서는 블록이 `agents` mod를 직접 가리키므로, 그 이름을 `agents-scope`로 바꿉니다. (이미 내 레이아웃을 쓰고 있다면 거기서 바꾸면 됩니다.)
3. 선택 사항으로, 단축키를 쓰려면 아래 내용(이 폴더의 [`keys.json`](keys.json)에도 있습니다)을 `~/.config/herdr-app/keys.json`의 `"global"` 항목에 넣습니다.

   ```json
   "alt-a": "agents-scope.toggle-scope"
   ```

   참고: `keys.json`을 한 번 고치면 Herdr는 파일 전체를 내 것으로 보고, 새 기본 단축키를 더 이상 넣어 주지 않습니다.
4. 검사합니다: `herdr-app check ~/.config/herdr-app/mods/agents-scope`

되돌리려면 `main` 레이아웃으로 바꾸거나(`Ctrl+Shift+L`) 파일을 지우면 됩니다. 기본 `agents` mod는 건드리지 않습니다.

## 참고

- 기본 `agents` mod를 복사한 것이라, 그 mod가 나중에 바뀌어도 자동으로 따라가지 않습니다.
- 범위는 공유 상태 `agents-scope.scope`에 저장됩니다(`"space"` 또는 `"all"`, 기본값 `"space"`).
- 다른 Space 알림 줄은 최상위 에이전트만 셉니다.

## 라이선스

원본인 Herdr 앱과 같은 Apache-2.0입니다. [`mods/agents-scope/main.js`](mods/agents-scope/main.js)는 Herdr 앱의 `agents` mod를 고친 사본이며, 바꾼 내용은 파일 맨 위에 적혀 있습니다.

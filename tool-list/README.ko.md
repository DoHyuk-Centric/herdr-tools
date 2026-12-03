# Tool List

[English](README.md) | **한국어**

[Herdr Tools](../README.ko.md)의 도구입니다.

내 컴퓨터에 설치된 Herdr Tools를 대화상자 하나에 모아 보여 줍니다. 도구마다 켜고 끄는 스위치, 하는 일, 단축키가 나옵니다.

![Tool List](preview.png)

## 더해지는 것

- **설치된 도구마다 한 줄.** 이름, 한 줄 설명, 단축키(있으면)가 나옵니다.
- **줄 끝의 스위치.**
  - 레이아웃에 들어가는 도구(Agents Scope)는 지금 화면의 레이아웃에 대해 켜고 끕니다. 켜면 Herdr 기본 패널 자리에 도구가 들어가고, 끄면 기본 패널이 돌아옵니다.
  - 대화상자로 여는 도구(Default Shell)는 어느 레이아웃에서나 동작합니다. 끄면 명령 팔레트에서 빠지고, 켜면 다시 나옵니다. 도구가 이미 바꿔 둔 것은 그대로 남습니다(골라 둔 셸은 유지됩니다).
- **연타해도 꼬이지 않습니다.** 스위치 하나가 적용되는 동안에는 어느 줄이든 다른 누름을 모두 무시하고, 스위치에 스피너가 돕니다. 스위치는 파일에서 다시 읽어 그리므로 항상 실제 설정을 보여 줍니다.
- **어디서 동작하는지.** 줄마다 "Any layout", "On in this layout", "Off in this layout" 중 하나가 표시됩니다. 맨 아래 줄에 지금 레이아웃 이름이 나옵니다.
- **여기서 열기.** 대화상자형 도구를 누르면(또는 그 줄에서 Enter) 바로 열립니다. 위아래 화살표로 이동, Space로 스위치 누르기, Esc로 닫기.

명령 팔레트(`Ctrl+Shift+P`)에서 **Tools: list**로 엽니다.

도구를 설치하거나 지워 주지는 않습니다.

## 설치

Herdr 데스크톱 앱이 필요합니다(앱 0.1.18 기준으로 만들었습니다). 앱 폴더는 `~/.config/herdr-app`입니다(Windows는 `C:\Users\<사용자>\.config\herdr-app`).

1. 이 폴더의 `mods/tool-list/`를 `~/.config/herdr-app/mods/`에 복사합니다.
2. 검사합니다: `herdr-app check ~/.config/herdr-app/mods/tool-list`

레이아웃 변경도 단축키도 필요 없습니다. 없애려면 폴더를 지우면 됩니다.

레이아웃 도구는 내 레이아웃에서만 켜고 끌 수 있습니다. Herdr 기본 레이아웃(`main`, `terminals`, `win98`)은 시작할 때마다 원본으로 바뀌기 때문에, 거기서는 스위치가 비활성이고 "Herdr's own layout"으로 표시됩니다. 내 사본을 한 번 만들어 두면 됩니다: `herdr-app do layout.clone '{"name":"main","as":"main-custom"}'`.

## 참고

- mod의 `mod.json`에 `tool` 항목이 있으면 목록에 나옵니다: `"tool": { "name": "...", "about": "...", "kind": "dialog" }`. 레이아웃에 들어가는 도구는 `"kind": "block", "replaces": "<대신 들어갈 자리의 mod>"`입니다. 이 저장소의 도구는 모두 이 항목을 갖고 있고, 직접 만든 mod도 이 항목을 넣으면 목록에 나옵니다.
- 이 항목이 생기기 전에 설치한 도구는 이 저장소의 `mod.json`을 다시 복사해야 합니다.
- `mods/` 안 각 폴더의 `mod.json`을 읽고, 프로그램은 실행하지 않습니다. 스위치는 파일 하나에 씁니다. 레이아웃 도구는 지금 레이아웃 파일(`layouts/<이름>.json`), 대화상자형 도구는 그 도구의 `mod.json`입니다.
- `replaces`가 없는 레이아웃 도구, 또는 대신 들어갈 패널이 없는 레이아웃에서는 스위치가 비활성입니다("Not available in this layout").
- 목록이 열려 있을 때 `tool-list.toggle-<mod>` 명령으로 그 도구의 스위치를 누를 수 있습니다(`herdr-app do tool-list.toggle-agents-scope`).
- 표시되는 단축키는 `keys.json`에서 그 도구의 명령에 묶인 첫 번째 키입니다.

## 라이선스

Herdr 앱과 같은 Apache-2.0입니다.

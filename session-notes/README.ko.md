# Session Notes

[English](README.md) | **한국어**

[Herdr Tools](../README.ko.md)의 도구입니다.

터미널마다 하나씩 두는 비공개 노트입니다. 터미널 머리줄마다 작은 버튼이 있어서, 그 터미널에서 하던 작업에 대해 적어 두고 싶은 것이 있을 때 언제든 열어서 쓰고 다시 읽습니다. 노트는 터미널을 따라갑니다. 앱을 껐다 켜도 그대로 있습니다. 노트는 이 컴퓨터의 파일로만 남습니다.

![Session Notes](preview.png)

## 더해지는 것

- **터미널마다 노트 하나.** 터미널(탭 안의 분할 창 하나하나)마다 노트가 따로 있고, 글 상자가 있는 대화상자로 열립니다. 머리줄에 Space, 탭, 터미널 이름이 나옵니다.
- **터미널마다 버튼.** 터미널 머리줄에 마우스를 올리면 분할·확대·닫기 버튼과 함께, 그 맨 왼쪽에 작은 노트 아이콘이 나타납니다. 누르면 그 터미널의 노트가 열립니다. 노트가 있는 터미널에서는 아이콘이 밝게 표시되고 마우스를 올리지 않아도 계속 보여서, 어느 터미널에 노트가 있는지 한눈에 알 수 있습니다.
- **쓰는 대로 저장.** 저장 버튼이 없습니다. 입력을 멈추고 0.5초 뒤에 저장되고, 대화상자를 닫을 때 한 번 더 저장됩니다.
- **터미널을 따라갑니다.** 터미널은 앱을 다시 시작해도 제자리에 있으므로, 다음에 돌아오면 노트가 그대로 있습니다. 탭이나 Space의 이름을 바꿔도 달라지지 않습니다.
- **All notes.** 저장된 모든 노트를 최근에 바뀐 순서로, 첫 줄과 바뀐 시각과 함께 보여 줍니다. 누르면 열립니다. 닫은 터미널의 노트는 "closed" 표시와 함께 여기 남아 있고, 지울 때까지 사라지지 않습니다(x를 누른 뒤 "Delete?"를 한 번 더 누르면 지워집니다).
- **비공개.** 노트는 `~/.config/herdr-app/session-notes/`의 일반 파일입니다. 이 도구는 노트를 어디로도 보내지 않습니다. 네트워크 전송도, 동기화도, 다른 머신이나 다른 Herdr 클라이언트와의 공유도 없습니다.

버튼 말고도 `Alt+N`과 명령 팔레트(`Ctrl+Shift+P`, **Session note: open**)로 지금 키보드가 있는 터미널의 노트를 엽니다.

## 설치

Herdr 데스크톱 앱이 필요합니다(앱 0.1.20 기준으로 만들었습니다). 앱 폴더는 `~/.config/herdr-app`입니다(Windows는 `C:\Users\<사용자>\.config\herdr-app`).

**가장 쉬운 방법:** [Tool List](../tool-list/README.ko.md)가 설치되어 있다면 **Tools: list**를 열고 **Get tools**에서 **Install**을 누르면 됩니다. 아래 단계를 대신 해 줍니다. 직접 하려면:

1. 이 폴더의 `mods/session-notes/`와 `mods/session-notes-pane/`을 `~/.config/herdr-app/mods/`에 복사합니다.
2. [`keys.json`](keys.json)의 단축키를 `~/.config/herdr-app/keys.json`의 `"global"` 항목에 넣습니다.

   ```json
   "alt-n": "mod.open:session-notes"
   ```

3. 버튼을 쓰려면 내 레이아웃 사본이 필요합니다(Herdr 기본 레이아웃은 시작할 때마다 원래대로 돌아갑니다).

   ```sh
   herdr-app do layout.clone '{"name":"main","as":"main-custom"}'
   ```

   `~/.config/herdr-app/layouts/main-custom.json`의 pane `header`에서 `"mod": "sheet-pane"`을 `"mod": "session-notes-pane"`으로 바꿉니다. Herdr 0.1.19보다 전에 복사한 레이아웃에서는 머리줄이 `pane` mod를 가리키므로 그 이름을 바꿉니다. (이미 내 레이아웃을 쓰고 있다면 거기서 바꿉니다.)

4. 둘 다 검사합니다: `herdr-app check ~/.config/herdr-app/mods/session-notes`, `herdr-app check ~/.config/herdr-app/mods/session-notes-pane`

버튼은 선택입니다. 3번을 건너뛰어도 단축키와 팔레트로 노트를 열 수 있습니다. 도구를 없애려면 머리줄의 mod를 원래대로(지금의 `main`을 복사한 레이아웃이라면 `"mod": "sheet-pane"`) 되돌린 뒤 두 폴더와 단축키를 지웁니다. 노트는 `~/.config/herdr-app/session-notes/`에 남으니, 노트도 없애려면 그 폴더까지 지웁니다.

## 참고

- `session-notes`가 대화상자입니다. `session-notes-pane`은 Herdr 기본 `pane` 머리줄(앱 0.1.20)을 복제해 노트 버튼을 더한 것입니다. 기본 mod는 건드리지 않고, 복제본은 기본 mod가 나중에 바뀌어도 따라가지 않습니다. [Tool List](../tool-list/README.ko.md)에는 "Session Notes Button"으로 나오고 거기서 끌 수 있습니다.
- 터미널마다 파일 하나입니다. `session-notes/<pane id>.json`에 글, 마지막으로 저장할 때의 터미널·탭·Space 이름, 시각이 들어갑니다. 내용을 모두 지운 노트는 파일도 지워집니다.
- "비공개"는 파일이 이 컴퓨터 밖으로 나가지 않는다는 뜻입니다. 암호화하지는 않으므로, 내 계정으로 실행되는 프로그램(터미널의 에이전트 포함)이 그 폴더를 찾아 들어가면 읽을 수 있습니다.
- 노트는 터미널의 pane에 붙습니다. 그 안의 에이전트 대화에 붙는 것이 아닙니다. 같은 터미널에서 새 대화를 시작해도 같은 노트가 보이고, 다른 터미널에서 대화를 이어 불러오면 노트는 따라오지 않습니다. 터미널을 닫으면 노트는 All notes에 남고, 새 터미널은 노트 없이 시작합니다.
- 다른 머신에 있는 터미널에도 노트를 쓸 수 있고, 그 노트 역시 이 컴퓨터에 저장됩니다.
- 버튼은 어느 터미널에 노트가 있는지를 대화상자에게서 전해 듣습니다. 노트 파일을 직접 지우면, 대화상자를 다음에 열 때까지 버튼이 밝게 남아 있습니다.
- `Alt+N`을 걸어 두면 그 키는 터미널로 가지 않습니다. 쓰는 프로그램에 그 키가 필요하면 다른 키로 바꿉니다.
- Windows 11에서 만들고 시험했습니다.

## 라이선스

Herdr 앱과 같은 Apache-2.0입니다. `session-notes-pane`은 기본 `pane` mod에서 나온 것이고, 바꾼 점은 그 `main.js` 맨 위에 적혀 있습니다.

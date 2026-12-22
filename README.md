<p align="center"><img src="docs/banner.svg" width="100%" alt="Exit Decoder: explains what cryptic crash codes mean"></p>

# exit-decoder

A [Claude Code](https://claude.com/claude-code) mod that explains opaque exit and crash codes. When a command fails with a code like `-1073741515`, `3221225477`, `53` or `137`, exit-decoder writes what it means under the tool call and tells Claude.

![exit-decoder explaining exit 53 and 0xC0000135](docs/screenshot.png)

*Real session. `start-app.cmd` is a stand-in that exits with 0xC0000135, the code Windows gives a program whose DLL is missing. PowerShell reported only its low byte, 53, so exit-decoder named the likely status and told Claude how to see the full code. Claude printed `$LASTEXITCODE`, and the second note decodes it.*

Windows crash codes reach Claude as large negative numbers, or cut down to their low byte, so it can't tell a missing DLL from an access violation or a 32/64-bit mismatch. It then tends to debug the wrong thing.

## Requirements

- Claude Code with mod support (built and tested on 2.1.346)
- Nothing else. On Windows it uses `certutil`, which ships with Windows, for codes not in its own table.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install exit-decoder --marketplace anvesh-pixel/claude-exit-decoder
```

Answer `y` to add the marketplace, then choose a scope (user installs it for every session).

From a shell:

```bash
claude plugin install exit-decoder --marketplace anvesh-pixel/claude-exit-decoder
```

In the desktop app, where `/plugin` doesn't run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `anvesh-pixel/claude-exit-decoder`, then **Add plugin**.

## What it decodes

- **Windows crash statuses** printed by a failed command, in hex or as signed or unsigned decimals: `0xC0000135` DLL not found, `0xC0000005` access violation, `0xC000007B` 32/64-bit mismatch, `0xC0000139` wrong DLL version, `0xC0000409` fail-fast or abort, `0xC00000FD` stack overflow, `0xC0000374` heap corruption, `0xC000001D` illegal instruction, `0xC000013A` Ctrl+C, `0xE0434352` uncaught .NET exception, `0xE06D7363` uncaught C++ exception, `0x80070005` access denied, and more. On Windows, any other status is looked up with `certutil -error`.
- **Windows exit codes**: 740 (needs admin), 9009 (cmd could not find the program), and the installer codes 1603, 1618, 1641 and 3010.
- **Signals**, reported by Bash as 128 + N: 137 SIGKILL (often the out-of-memory killer), 139 SIGSEGV, 134 SIGABRT, 143 SIGTERM, 130 SIGINT, 141 SIGPIPE, and others.
- **Codes cut to their low byte**: the PowerShell tool reports `-1073741515` as `53`. For an exit like that, exit-decoder lists the statuses that end in that byte and tells Claude to print `$LASTEXITCODE` for the full code.
- **Git Bash quirks**: exit 127 with `error while loading shared libraries: X.dll` is a missing DLL, not a missing command, and 139 on Windows is an access violation.
- **robocopy**: exits 1 to 7 mean success, so Claude doesn't try to fix a copy that worked.

It looks only at failed `Bash` and `PowerShell` calls, and adds nothing to a plain `exit 1`.

## Limits

- A number counts as a code only next to words like `exit code`, `status` or `errorlevel`, or as a bare `0xC…`, `0x8…` or `0xE…` value. In a failed command's output, a status quoted for another reason can still be picked up.
- The `certutil` lookup runs on Windows only. Elsewhere, codes outside the tables get no note.

## Develop

```bash
git clone https://github.com/anvesh-pixel/claude-exit-decoder
cd claude-exit-decoder
claude plugin validate .
claude plugin test .
claude --plugin-dir .
```

The decoder (`hooks/decode.ts`) is pure, so its tests call it directly.

## License

MIT

---

Made by [Anveshh](https://github.com/anvesh-pixel). See my other little helpers there.

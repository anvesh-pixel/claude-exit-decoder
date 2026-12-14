import { expect, test } from 'claude-code/testing'
import { decode } from './decode'

function notes(tool: 'Bash' | 'PowerShell', text: string, command: string): string {
  return decode({ tool, platform: 'windows', text, command }).findings.join(' | ')
}

test('Git Bash 127 with the MSYS DLL message is named as a missing DLL', async () => {
  const out = notes('Bash', 'Exit code 127\n/usr/bin/bash: error while loading shared libraries: api-ms-win-core-delayload-l1-1-0.dll: cannot open shared object file: No such file or directory', './app.exe')
  expect(/DLL/i.test(out)).toEqual(true)
})

test('a crash status printed in the output is decoded', async () => {
  const out = notes('PowerShell', 'Exit code 1\nProcess exited with code 3221225477', 'dotnet run')
  expect(/0xC0000005/i.test(out)).toEqual(true)
})

test('137 reads as killed (SIGKILL)', async () => {
  const out = notes('Bash', 'Exit code 137', 'node build.js')
  expect(/SIGKILL|kill/i.test(out)).toEqual(true)
})

test('a plain exit 1 gets no note', async () => {
  expect(notes('Bash', 'Exit code 1\nls: cannot access nope', 'ls nope')).toEqual('')
})

test('a full code printed via $LASTEXITCODE is decoded, with no low-byte guess', async () => {
  const out = notes('PowerShell', 'Exit code 53\nLASTEXITCODE=-1073741515', '.\\start-app.cmd; "LASTEXITCODE=$LASTEXITCODE"')
  expect([/0xC0000135.*STATUS_DLL_NOT_FOUND/.test(out), /low byte/.test(out)]).toEqual([true, false])
})

test('PowerShell exit 53 alone gets the low-byte hint', async () => {
  const out = notes('PowerShell', 'Exit code 53', '.\\start-app.cmd')
  expect([/low byte/.test(out), /0xC0000135/.test(out), /LASTEXITCODE/.test(out)]).toEqual([true, true, true])
})

test('Git Bash 139 that already printed 0xC0000005 is said once', async () => {
  const out = notes('Bash', 'Exit code 139\n/usr/bin/bash: line 1:  1261 Segmentation fault      cmd //c "exit -1073741819"', 'cmd //c "exit -1073741819"')
  expect([/STATUS_ACCESS_VIOLATION/.test(out), /SIGSEGV/.test(out)]).toEqual([true, false])
})

test('robocopy 1 is a success, not a failure', async () => {
  expect(/robocopy exit 1 means success/.test(notes('PowerShell', 'Exit code 1', 'robocopy src dst /E'))).toEqual(true)
})

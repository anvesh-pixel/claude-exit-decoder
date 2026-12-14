// Pure decoding: no `$`, so tests can call it directly.

type Entry = readonly [name: string, meaning: string]

// Windows statuses, HRESULTs and exception codes, unsigned.
export const WINDOWS_STATUS: Record<number, Entry> = {
  0xc0000005: ['STATUS_ACCESS_VIOLATION', 'the program crashed reading or writing invalid memory (null pointer, use after free)'],
  0xc0000135: ['STATUS_DLL_NOT_FOUND', 'a DLL the program needs was not found: a missing runtime (VC++ redistributable, .NET, Qt) or a folder missing from PATH'],
  0xc0000139: ['STATUS_ENTRYPOINT_NOT_FOUND', 'a DLL was found but is the wrong version: a function the program imports is missing from it'],
  0xc000007b: ['STATUS_INVALID_IMAGE_FORMAT', '32-bit/64-bit mismatch between the program and one of its DLLs'],
  0xc00000fd: ['STATUS_STACK_OVERFLOW', 'stack overflow: runaway recursion or a very large stack allocation'],
  0xc0000409: ['STATUS_STACK_BUFFER_OVERRUN', 'fail-fast: a security check, abort() or a Rust panic with panic=abort ended the process'],
  0xc0000374: ['STATUS_HEAP_CORRUPTION', 'heap corruption: a double free or a write past the end of an allocation'],
  0xc000001d: ['STATUS_ILLEGAL_INSTRUCTION', 'the CPU does not support an instruction in the program (built for AVX2 or newer?)'],
  0xc0000094: ['STATUS_INTEGER_DIVIDE_BY_ZERO', 'integer division by zero'],
  0xc0000142: ['STATUS_DLL_INIT_FAILED', 'a DLL failed to initialize: often a broken install, or Windows out of desktop heap with many processes open'],
  0xc000013a: ['STATUS_CONTROL_C_EXIT', 'stopped by Ctrl+C or by its console window closing'],
  0xc0000017: ['STATUS_NO_MEMORY', 'out of memory'],
  0xc0000022: ['STATUS_ACCESS_DENIED', 'access denied'],
  0x80000003: ['STATUS_BREAKPOINT', 'hit a breakpoint with no debugger attached: usually a failed assert in a debug build'],
  0xe0434352: ['CLR_EXCEPTION', 'a .NET exception was not caught: its message is usually earlier in the output, or in Event Viewer > Windows Logs > Application'],
  0xe06d7363: ['MSVC_CPP_EXCEPTION', 'a C++ exception was not caught'],
  0xc06d007e: ['DELAYLOAD_MODULE_NOT_FOUND', 'a delay-loaded DLL was not found'],
  0x80070005: ['E_ACCESSDENIED', 'access denied: it needs admin rights, or the file is read-only or locked'],
  0x8007000e: ['E_OUTOFMEMORY', 'out of memory'],
  0x800700c1: ['ERROR_BAD_EXE_FORMAT', 'not a valid program for this CPU or Windows version (wrong architecture or a corrupt file)'],
}

// Windows exit codes that are not statuses.
export const WINDOWS_EXIT: Record<number, Entry> = {
  740: ['ERROR_ELEVATION_REQUIRED', 'it must run as administrator: ask the user to run it from an elevated terminal'],
  9009: ['cmd: command not found', 'cmd.exe could not find the program: not installed, not on PATH, or the Microsoft Store "python" alias'],
  1603: ['ERROR_INSTALL_FAILURE', 'the installer failed: rerun msiexec with /l*v install.log and read the log'],
  1618: ['ERROR_INSTALL_ALREADY_RUNNING', 'another installation is in progress: wait for it, then retry'],
  1641: ['ERROR_SUCCESS_REBOOT_INITIATED', 'installed; Windows is restarting to finish'],
  3010: ['ERROR_SUCCESS_REBOOT_REQUIRED', 'installed, but Windows needs a restart to finish'],
}

// Shells report "killed by signal N" as exit code 128 + N.
export const SIGNALS: Record<number, Entry> = {
  1: ['SIGHUP', 'its terminal hung up'],
  2: ['SIGINT', 'interrupted (Ctrl+C)'],
  3: ['SIGQUIT', 'quit, asking for a core dump'],
  4: ['SIGILL', 'illegal CPU instruction (built for a newer CPU?)'],
  6: ['SIGABRT', 'aborted itself: a failed assertion, a panic or abort()'],
  7: ['SIGBUS', 'bad memory access (misaligned, or a truncated memory-mapped file)'],
  8: ['SIGFPE', 'arithmetic error such as integer division by zero'],
  9: ['SIGKILL', 'killed outright: usually the out-of-memory killer, a timeout or kill -9'],
  11: ['SIGSEGV', 'crashed reading or writing invalid memory'],
  13: ['SIGPIPE', 'its output pipe closed early (for example piped into head): usually harmless'],
  14: ['SIGALRM', 'a timer alarm ended it'],
  15: ['SIGTERM', 'asked to stop: a timeout, kill or shutdown'],
}

const hex8 = (n: number) => `0x${n.toString(16).toUpperCase().padStart(8, '0')}`

/** 0xC0000135 (-1073741515) for statuses, the plain number for small codes. */
export const display = (n: number): string => (n > 0xffff ? `${hex8(n)} (${n | 0})` : String(n))

const toU32 = (raw: string): number | undefined => {
  const n = /^0x/i.test(raw) ? parseInt(raw.slice(2), 16) : Number(raw)
  if (!Number.isInteger(n) || n > 0xffffffff || n < -0x80000000) return undefined
  return n < 0 ? n + 0x100000000 : n
}

// A number next to a word that says it is an exit or error code.
const CODE_NEAR_WORD =
  /\b(?:\$?lastexitcode|exit(?:ed)?(?:\s+with)?(?:\s+(?:code|status))?|exit\s*code|exit\s*status|returned\s+non-zero\s+exit\s+status|return\s*code|error\s*code|errorlevel|status(?:\s+code)?|code)\s*[:=]?\s*\(?\s*(-?\d{3,10}|0x[0-9a-f]{3,8})\b/gi
// A bare Windows status anywhere: 0xC0000005, 0x80070005, 0xE0434352.
const BARE_STATUS = /\b0x[ce8][0-9a-f]{7}\b/gi

/** Windows codes printed in a command's output by npm, node, python, cargo, dotnet, ctest... */
export const codesInText = (text: string): number[] => {
  const out = new Set<number>()
  for (const m of text.matchAll(CODE_NEAR_WORD)) {
    const n = toU32(m[1] ?? '')
    if (n !== undefined && (WINDOWS_STATUS[n] || WINDOWS_EXIT[n] || n >= 0x80000000)) out.add(n)
  }
  for (const m of text.matchAll(BARE_STATUS)) {
    const n = toU32(m[0])
    if (n !== undefined) out.add(n)
  }
  return [...out].slice(0, 3)
}

// Which Windows codes end in a given low byte: what an 8-bit exit code may have been.
const lowByte = (statuses: boolean): Map<number, number[]> => {
  const map = new Map<number, number[]>()
  const keys = [...(statuses ? Object.keys(WINDOWS_STATUS) : []), ...Object.keys(WINDOWS_EXIT)].map(Number)
  for (const k of keys) map.set(k & 0xff, [...(map.get(k & 0xff) ?? []), k])
  return map
}

const ROBOCOPY_BITS = ['files were copied', 'the destination has extra files', 'some files are mismatched']

export type DecodeInput = { tool: string; platform: string; text: string; command: string }
export type Decoded = { findings: string[]; unknown: number[] }

export const decode = ({ tool, platform, text, command }: DecodeInput): Decoded => {
  const findings: string[] = []
  const unknown: number[] = []
  const isWindows = platform === 'windows'

  const inText = codesInText(text)
  for (const n of inText) {
    const hit = WINDOWS_STATUS[n] ?? WINDOWS_EXIT[n]
    if (hit) findings.push(`${display(n)} = ${hit[0]}: ${hit[1]}`)
    else unknown.push(n)
  }

  const exit = Number(/^Exit code (\d+)/.exec(text)?.[1] ?? NaN)
  if (!Number.isInteger(exit) || exit === 0) return { findings, unknown }

  if (/\brobocopy\b/i.test(command) && exit < 8) {
    const why = ROBOCOPY_BITS.filter((_, i) => exit & (1 << i)).join(', ')
    findings.push(`robocopy exit ${exit} means success (${why}): robocopy uses 0-7 for success and 8 or more for failure`)
    return { findings, unknown }
  }

  const sig = SIGNALS[exit - 128]
  if (sig && !(isWindows && tool === 'PowerShell')) {
    // The output already named the access violation: the signal line would only repeat it.
    if (isWindows && exit === 139 && inText.includes(0xc0000005)) return { findings, unknown }
    const windowsNote = isWindows && exit === 139 ? ' (on Windows: 0xC0000005 STATUS_ACCESS_VIOLATION)' : ''
    findings.push(`exit ${exit} = killed by ${sig[0]}${windowsNote}: ${sig[1]}`)
    return { findings, unknown }
  }

  if (exit === 126) {
    findings.push('exit 126: found but not executable (no execute permission, or built for another OS or CPU)')
  } else if (exit === 127) {
    const dll = /error while loading shared libraries: ([^:\s]+\.dll)/i.exec(text)?.[1]
    if (isWindows && dll) {
      findings.push(
        `exit 127 = ${display(0xc0000135)} STATUS_DLL_NOT_FOUND: Git Bash prints that message for this crash code; ${dll} or another DLL the program needs is missing`,
      )
    } else if (/command not found|not recognized|No such file or directory/i.test(text)) {
      findings.push('exit 127: command not found (not installed, or not on PATH)')
    } else if (isWindows && tool === 'Bash') {
      findings.push(
        'exit 127 without "command not found": Git Bash reports most Windows crash codes (stack overflow, fail-fast, missing DLL) as 127. Run the program from PowerShell and print $LASTEXITCODE for the real code',
      )
    }
  } else if (isWindows && inText.length === 0 && exit > 2) {
    const maybe = lowByte(tool === 'PowerShell').get(exit) ?? []
    if (maybe.length > 0) {
      const names = maybe.map(k => `${display(k)} ${(WINDOWS_STATUS[k] ?? WINDOWS_EXIT[k])?.[0] ?? ''}`).join(' or ')
      const how = tool === 'PowerShell' ? 'Print $LASTEXITCODE right after the program' : 'Run the program from PowerShell and print $LASTEXITCODE'
      findings.push(`exit ${exit} is only the low byte of the real code on Windows; it may be ${names}. ${how} to see the full code`)
    }
  }

  return { findings, unknown }
}

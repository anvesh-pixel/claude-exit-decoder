import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { ExitDecoderNotes } from '../types'
import { decode, display } from './decode'

// The line drawn under each tool row this mod explained, by tool_use_id.
const notes = atom({ plugin: 'exit-decoder', key: 'notes' } as const, {} as ExitDecoderNotes, {
  shape: 'notes-1',
})

const KEEP = 60

// Windows knows every status by name: certutil ships with Windows and prints
// "0xc0000135 (NT: 0xc0000135 STATUS_DLL_NOT_FOUND) -- ..." then the message.
const lookUp = async ($: EngineInterface, n: number): Promise<string | undefined> => {
  const ran = await $.process.run(['certutil', '-error', `0x${n.toString(16)}`], { timeoutMs: 10000 })
  const name = /\((?:NT|WIN32|HRESULT)?:?\s*(?:0x[0-9a-f]+|\d+)\s+([A-Za-z_][A-Za-z0-9_]+)\)/i.exec(ran.stdout)?.[1]
  const message = /Error message text:\s*(.+)/i.exec(ran.stdout)?.[1]?.trim()
  return name ? `${display(n)} = ${name}${message ? `: ${message}` : ''}` : undefined
}

export const register: Register = on => {
  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if ((e.tool !== 'Bash' && e.tool !== 'PowerShell') || !ran.isError) return ran

    const { platform } = await $.session.info()
    const command = (e as { command?: unknown }).command
    const { findings, unknown } = decode({
      tool: e.tool,
      platform: platform ?? 'unknown',
      text: ran.text ?? '',
      command: typeof command === 'string' ? command : '',
    })

    if (platform === 'windows') {
      for (const n of unknown) {
        const named = await lookUp($, n)
        if (named) findings.push(named)
      }
    }
    if (findings.length === 0) return ran

    const line = `exit-decoder: ${findings.join(' · ')}`
    await update($, notes, all => {
      const merged = { ...all, [e.tool_use_id ?? '']: line }
      const keys = Object.keys(merged)
      for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) delete merged[k]
      return merged
    })

    return { ...ran, context: [...(ran.context ?? []), line] }
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const line = (await read($, notes))[e.props.tool_use_id]
    if (!line) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const row = await next(e)

    return (
      <Box flexDirection="column">
        {row}
        <Box paddingLeft={2}>
          <Text color="warning">{line}</Text>
        </Box>
      </Box>
    )
  })
}

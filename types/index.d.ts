/** One line per tool call, keyed by its tool_use_id. */
export type ExitDecoderNotes = Record<string, string>

declare module 'claude-code' {
  interface PluginState {
    'exit-decoder': { notes: Shaped<ExitDecoderNotes> }
  }
}

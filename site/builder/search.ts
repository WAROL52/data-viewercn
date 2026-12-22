/** Finding a text among the hundreds of the viewer, by its key or by what it says. */
import type { MessageKey } from "../../src/model/i18n"
import { messageGroups } from "./registry"
import { type BuilderState, builtinMessages, overrides } from "./state"

export interface MessageQuery {
  query?: string
  group?: string
  changedOnly?: boolean
}

const plain = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()

export function searchMessages(
  state: BuilderState,
  { query = "", group, changedOnly = false }: MessageQuery = {},
): MessageKey[] {
  const builtin = builtinMessages(state.locale)
  const changed = overrides(state)
  const wanted = plain(query.trim())
  return messageGroups()
    .filter((g) => !group || g.id === group)
    .flatMap((g) => g.keys)
    .filter((key) => !changedOnly || key in changed)
    .filter((key) => plain(`${key}\n${builtin[key]}\n${changed[key] ?? ""}`).includes(wanted))
}

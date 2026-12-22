/** The props of the viewer a state asks for. */
import { en, type MessageKey } from "../../../src/model/i18n"
import { type BuilderState, overrides } from "../state"

export function toProps(state: BuilderState): string {
  const changed = overrides(state)
  const keys = (Object.keys(en) as MessageKey[]).filter((key) => key in changed)
  const props = [
    ...(state.locale === "en" ? [] : [`  locale="${state.locale}"`]),
    ...(keys.length > 0 ? ["  messages={messages}"] : []),
  ]
  if (props.length === 0) return ""
  const dictionary =
    keys.length === 0
      ? ""
      : [
          'import type { Messages } from "@/data-viewercn/model/i18n"',
          "",
          "const messages: Partial<Messages> = {",
          ...keys.map((key) => `  ${JSON.stringify(key)}: ${JSON.stringify(changed[key])},`),
          "}",
          "",
          "",
        ].join("\n")
  return `${dictionary}<DataViewer\n${props.join("\n")}\n  // … vos autres props\n/>\n`
}

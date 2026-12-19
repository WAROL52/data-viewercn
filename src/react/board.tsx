"use client"

/** Board layout (Q16): the `board` primitive rendered as lanes of columns of cards. */
import { createParts } from "@ui-sdk/react/primitive"
import { type ReactNode, useMemo } from "react"
import { board } from "../core/board/board.ts"
import {
  boardListKey,
  boardLists,
  boardPatch,
  buildBoard,
  parseBoardListKey,
} from "../model/board.ts"
import { type Item, itemTitle } from "../model/fields.ts"
import { cellText } from "../model/table.ts"
import { useViewer } from "./viewer.tsx"

const parts = createParts(board, { root: "div", list: "div", card: "div" })

export function BoardView(): ReactNode {
  const { fields, state, result, t, locale, api, commit, editable } = useViewer()
  const model = useMemo(
    () => buildBoard(result.items, fields, state),
    [result.items, fields, state],
  )
  const lists = useMemo(() => boardLists(model), [model])
  const byId = useMemo(() => new Map(result.items.map((i) => [String(i.id), i])), [result.items])
  const labels = useMemo(
    () => Object.fromEntries([...byId].map(([id, item]) => [id, itemTitle(item, fields)])),
    [byId, fields],
  )
  const listLabels = useMemo(
    () =>
      Object.fromEntries(
        model.lanes.flatMap((lane) =>
          model.columns.map((column) => [
            boardListKey(lane.key, column.key),
            [lane.label, column.label || t("common.noValue")].filter(Boolean).join(" · "),
          ]),
        ),
      ),
    [model, t],
  )
  const noValue = t("common.noValue")
  return (
    <parts.Root
      lists={lists}
      labels={labels}
      listLabels={listLabels}
      label={t("layout.board")}
      readOnly={!editable}
      onOpen={(id) => api.openItem(id)}
      onListsChange={(_next, details) => {
        const { lane, column } = parseBoardListKey(details.to)
        void commit(byId.get(details.key) as Item, boardPatch(model, column, lane))
      }}
      className="dv-board"
    >
      {model.lanes.map((lane) => (
        <section key={lane.key} className="dv-lane">
          {model.laneKey ? <h3>{lane.label || noValue}</h3> : null}
          <div className="dv-columns">
            {model.columns.map((column, index) => {
              const key = boardListKey(lane.key, column.key)
              const cards = lane.cells[index] as Item[]
              return (
                <div
                  key={key}
                  className="dv-column"
                  style={column.color ? ({ "--dv-color": column.color } as object) : undefined}
                >
                  <h4>
                    {column.label || noValue} <span>{cards.length}</span>
                  </h4>
                  <parts.List value={key}>
                    {cards.map((item) => (
                      <parts.Card key={String(item.id)} value={String(item.id)}>
                        <strong>{labels[String(item.id)]}</strong>
                        {Object.keys(fields)
                          .filter((k) => k !== model.columnKey && fields[k]?.type !== "text")
                          .slice(0, 2)
                          .map((k) => {
                            const text = cellText(fields[k], item[k], locale)
                            return text ? <span key={k}>{text}</span> : null
                          })}
                      </parts.Card>
                    ))}
                  </parts.List>
                </div>
              )
            })}
          </div>
        </section>
      ))}
    </parts.Root>
  )
}

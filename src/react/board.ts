"use client"
/** Board layout (Q16): columns by a field, swimlanes by `group`, drag and drop to move a card. */
import type { ChangeEvent, DragEvent, ReactElement } from "react"
import { type Board, boardPatch, buildBoard } from "../core/board.ts"
import { fieldLabel, type Item, valueKey } from "../core/fields.ts"
import { ActionsMenu, CellValue, h, ItemLink, useViewer } from "./core.ts"

export function BoardView(): ReactElement {
  const ctx = useViewer()
  const { state, fields, result, t } = ctx
  const board: Board = buildBoard(result.items, fields, state)
  const titleKey = Object.keys(fields)[0] as string
  const shown = (state.fields ?? Object.keys(fields)).filter(
    (k) => k !== titleKey && k !== board.columnKey && k !== board.laneKey,
  )
  const move = (id: string, column: string, lane: string): void => {
    const item = result.items.find((i) => String(i.id) === id)
    if (item) ctx.commit(item, boardPatch(board, column, lane))
  }
  const card = (item: Item, laneKey: string): ReactElement =>
    h(
      "article",
      {
        key: String(item.id),
        className: "dv-card",
        draggable: ctx.editable,
        "data-id": String(item.id),
        onDragStart: (e: DragEvent) => e.dataTransfer.setData("text/plain", String(item.id)),
      },
      ctx.renderers.card
        ? ctx.renderers.card(item, ctx)
        : h(
            "div",
            null,
            h(ItemLink, { item }, h(CellValue, { field: titleKey, item })),
            ...shown.map((k) =>
              h(
                "div",
                { key: k, className: "dv-prop" },
                h("span", null, fieldLabel(k, fields[k])),
                h(CellValue, { field: k, item }),
              ),
            ),
          ),
      h(ActionsMenu, { item }),
      ctx.editable && board.columnKey
        ? h(
            "select",
            {
              "aria-label": fieldLabel(board.columnKey, fields[board.columnKey]),
              value: valueKey(fields[board.columnKey], item[board.columnKey]),
              onChange: (e: ChangeEvent<HTMLSelectElement>) =>
                move(String(item.id), e.target.value, laneKey),
            },
            ...board.columns.map((c) =>
              h("option", { key: c.key, value: c.key }, c.label || t("common.noValue")),
            ),
          )
        : null,
    )
  return h(
    "div",
    { className: "dv-board" },
    h(
      "div",
      { className: "dv-board-head" },
      ...board.columns.map((c) =>
        h(
          "h3",
          { key: c.key, style: c.color ? { "--dv-color": c.color } : undefined },
          c.label || t("common.noValue"),
        ),
      ),
    ),
    ...board.lanes.map((lane) =>
      h(
        "section",
        { key: lane.key, className: "dv-lane" },
        board.laneKey ? h("h4", null, lane.label || t("common.noValue")) : null,
        h(
          "div",
          { className: "dv-lane-cells" },
          ...lane.cells.map((cell, i) => {
            const column = board.columns[i]?.key as string
            return h(
              "div",
              {
                key: column,
                className: "dv-cell-drop",
                "data-column": column,
                onDragOver: (e: DragEvent) => e.preventDefault(),
                onDrop: (e: DragEvent) => {
                  e.preventDefault()
                  move(e.dataTransfer.getData("text/plain"), column, lane.key)
                },
              },
              ...(cell.length
                ? cell.map((item) => card(item, lane.key))
                : [h("p", { key: "empty", className: "dv-empty" }, t("board.empty"))]),
            )
          }),
        ),
      ),
    ),
  )
}

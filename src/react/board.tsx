"use client"

/** Board layout (Q16): the `board` primitive rendered as lanes of columns of cards. */
import { createParts } from "@ui-sdk/react/primitive"
import { EllipsisIcon } from "lucide-react"
import { type ReactNode, useMemo, useState } from "react"
import { flushSync } from "react-dom"
import { Button, buttonVariants } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { board } from "../core/board/board"
import {
  boardListKey,
  boardLists,
  boardPatch,
  buildBoard,
  cardFieldKeys,
  parseBoardListKey,
} from "../model/board"
import { aggregate } from "../model/engine"
import { fieldLabel, type Item, itemTitle } from "../model/fields"
import { cellText, groupSpread, moveColumn, sharesOf } from "../model/table"
import { AddColumn, ColumnHead, LimitDialog } from "./board-column"
import { MoreCards } from "./board-more"
import { Reveal, useReveal } from "./board-reveal"
import { GroupLine } from "./group-line"
import { RowMenu } from "./row-menu"
import { useFillHeight } from "./use-fill-height"
import { useMenus } from "./use-menus"
import { useViewer } from "./viewer"

const parts = createParts(board, { root: "div", column: "div", list: "div", card: "div" })

export function BoardView(): ReactNode {
  const { fields, state, result, t, locale, api, save, editable, pages } = useViewer()
  const model = useMemo(
    () => buildBoard(result.items, fields, state, result),
    [result, fields, state],
  )
  // The lanes folded away take no card moves.
  const closed = useMemo(
    () => new Set(model.laneKey ? (state.closed ?? []) : []),
    [model, state.closed],
  )
  const lists = useMemo(
    () => boardLists({ ...model, lanes: model.lanes.filter((l) => !closed.has(l.key)) }),
    [model, closed],
  )
  const reveal = useReveal()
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
  const menuOf = useMenus()
  const fill = useFillHeight()
  const [limiting, setLimiting] = useState<string | null>(null)
  const columns = model.columns.map((column, index) => {
    const cards = model.lanes.flatMap((lane) => lane.cells[index] as Item[])
    const { op, field } = state.aggregate
    // A server has counted the cards it has not sent.
    const counted = result.columns?.find((c) => c.key === column.key)
    const total =
      op === "sum"
        ? counted
          ? counted.aggregate
          : aggregate(cards, state.aggregate, fields)
        : null
    return {
      column,
      name: column.label || noValue,
      count: result.columns ? (counted?.count ?? 0) : cards.length,
      sum:
        total === null
          ? undefined
          : `${fieldLabel(String(field), fields[String(field)])}: ${total}`,
    }
  })
  const shownFields = cardFieldKeys(fields, state)
  // More cards come at the end of the last lane open, under those there are.
  const lastOpen = model.lanes.filter((lane) => !closed.has(lane.key)).at(-1)?.key
  // End goes to the last card of the board: that of the last column with cards, lowest lane.
  const last = model.lanes
    .filter((lane) => !closed.has(lane.key))
    .flatMap((lane) =>
      model.columns.map((column, index) => ({
        list: boardListKey(lane.key, column.key),
        total: (lane.cells[index] as Item[]).length,
      })),
    )
    .filter((list) => list.total > 0)
    .at(-1)
  // The cards rendered, which are those that need a menu.
  const rendered = model.lanes
    .filter((lane) => !closed.has(lane.key))
    .flatMap((lane) =>
      model.columns.flatMap((column, index) =>
        reveal.shown(boardListKey(lane.key, column.key), lane.cells[index] as Item[]),
      ),
    )
  const keys = model.columns.map((c) => c.key)
  const columnLabels = Object.fromEntries(
    columns.map((head) => [head.column.key, t("board.column", { column: head.name })]),
  )
  /** Keeps the hidden columns where they are, and puts the shown ones in their new order. */
  const orderColumns = (shown: string[]): void => {
    let next = 0
    void api.setColumnOrder(
      model.options.map((c) => (keys.includes(c.key) ? (shown[next++] as string) : c.key)),
    )
  }
  return (
    <>
      <parts.Root
        lists={lists}
        labels={labels}
        listLabels={listLabels}
        label={t("layout.board")}
        columns={keys}
        columnLabels={columnLabels}
        onColumnsChange={orderColumns}
        columnStep={flushSync}
        readOnly={!editable}
        onOpen={(id) => api.openItem(id)}
        onMenu={(id, { event }) => void menuOf(id).open({ anchor: event.target as Element })}
        onListsChange={(_next, details) => {
          const { lane, column } = parseBoardListKey(details.to)
          void save(byId.get(details.key) as Item, boardPatch(model, column, lane))
        }}
        className="dv-board"
        data-summed={state.aggregate.op === "sum" ? "" : undefined}
        ref={fill}
        style={{ "--dv-columns": model.columns.length } as object}
      >
        {({ order }) => (
          <>
            {/* The names stay at the top while the cards scroll. */}
            <div className="dv-board-head">
              {order.map((key, index) => {
                const head = columns[keys.indexOf(key)] as (typeof columns)[number]
                return (
                  <ColumnHead
                    key={key}
                    head={parts.Column}
                    {...head}
                    first={index === 0}
                    last={index === order.length - 1}
                    onLimit={() => setLimiting(key)}
                    onMove={(to) => orderColumns(moveColumn(order, key, to))}
                  />
                )
              })}
              <AddColumn
                columns={model.options.map((c) => ({ key: c.key, name: c.label || noValue }))}
              />
            </div>
            {model.lanes.map((lane) => {
              const open = !closed.has(lane.key)
              const items = lane.cells.flat()
              const counted = result.groups?.find((g) => g.key === lane.key)
              const color = model.laneKey
                ? fields[model.laneKey]?.options?.find((o) => o.value === lane.key)?.color
                : undefined
              return (
                <Collapsible
                  key={lane.key}
                  className="dv-lane"
                  open={open}
                  onOpenChange={(next) => {
                    const others = [...closed].filter((k) => k !== lane.key)
                    void api.setClosed(next ? others : [...others, lane.key])
                  }}
                >
                  {model.laneKey ? (
                    <h3 className="dv-lane-head">
                      <CollapsibleTrigger
                        render={
                          <Button
                            variant="ghost"
                            className="h-auto w-full justify-start rounded-none p-0 font-semibold whitespace-normal"
                          />
                        }
                      >
                        <GroupLine
                          color={color}
                          label={lane.label}
                          count={counted?.count ?? items.length}
                          aggregate={
                            counted ? counted.aggregate : aggregate(items, state.aggregate, fields)
                          }
                          spread={
                            counted?.spread
                              ? sharesOf(fields, counted.spread)
                              : groupSpread(items, fields, model.laneKey)
                          }
                        />
                      </CollapsibleTrigger>
                    </h3>
                  ) : null}
                  <CollapsibleContent className="dv-columns">
                    {order.map((column) => {
                      const index = keys.indexOf(column)
                      const key = boardListKey(lane.key, column)
                      const cards = lane.cells[index] as Item[]
                      const limit = reveal.limit(key)
                      return (
                        // biome-ignore lint/a11y/noStaticElementInteractions: hears which card is pressed, focused or left for the end
                        <div
                          key={key}
                          className="dv-column"
                          onKeyDownCapture={(event) => {
                            // A card has the focus here, so the board has a last card to show.
                            if (event.key !== "End") return
                            const { list, total } = last as { list: string; total: number }
                            flushSync(() => reveal.grow(list, total))
                          }}
                        >
                          <parts.List value={key}>
                            {reveal.shown(key, cards).map((item, at) => {
                              const id = String(item.id)
                              const hold = () => {
                                reveal.held.current = id
                                // The arrows go on from the last card rendered to the next ones.
                                if (at === limit - 1 && limit < cards.length)
                                  reveal.more(key, limit)
                              }
                              return (
                                <parts.Card key={id} value={id} onFocus={hold} onPointerDown={hold}>
                                  <strong>{labels[id]}</strong>
                                  {/* For the pointer: an option holds no control. The keys have
                                      Shift+F10, which the card says. */}
                                  {/* biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/noStaticElementInteractions: see above */}
                                  <span
                                    data-card-menu=""
                                    aria-hidden="true"
                                    title={t("table.actions", { item: id })}
                                    className={buttonVariants({
                                      variant: "ghost",
                                      size: "icon-xs",
                                    })}
                                    onClick={(event) =>
                                      void menuOf(id).open({ anchor: event.currentTarget })
                                    }
                                  >
                                    <EllipsisIcon aria-hidden="true" />
                                  </span>
                                  <span className="dv-card-fields">
                                    {shownFields.map((k) => {
                                      const text = cellText(fields[k], item[k], locale)
                                      const color = fields[k]?.options?.find(
                                        (o) => o.value === item[k],
                                      )?.color
                                      return text ? (
                                        <span
                                          key={k}
                                          data-type={fields[k]?.type}
                                          style={
                                            color ? ({ "--dv-color": color } as object) : undefined
                                          }
                                        >
                                          {text}
                                        </span>
                                      ) : null
                                    })}
                                  </span>
                                </parts.Card>
                              )
                            })}
                          </parts.List>
                          {limit < cards.length ? (
                            <Reveal
                              list={key}
                              limit={limit}
                              total={cards.length}
                              onReach={reveal.grow}
                            />
                          ) : pages?.columns?.[column]?.hasMore && lane.key === lastOpen ? (
                            <MoreCards
                              pages={pages.columns[column]}
                              column={(columns[index] as (typeof columns)[number]).name}
                            />
                          ) : null}
                        </div>
                      )
                    })}
                  </CollapsibleContent>
                </Collapsible>
              )
            })}
          </>
        )}
      </parts.Root>
      {/* Outside the board, so the keys pressed in a menu don't move its cards. */}
      {rendered.map((item) => {
        const id = String(item.id)
        return <RowMenu key={id} item={item} controller={menuOf(id)} />
      })}
      <LimitDialog column={limiting} onClose={() => setLimiting(null)} />
    </>
  )
}

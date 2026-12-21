import { defineFields, field } from "../../src/model/fields.ts"

export const fields = defineFields({
  title: field.text({ label: "Title" }),
  status: field.select(
    [
      { value: "Todo", color: "#d97706" },
      { value: "Done", color: "#16a34a" },
    ],
    { label: "Status" },
  ),
  estimate: field.number({ label: "Estimate" }),
  due: field.date({ label: "Due" }),
  urgent: field.boolean({ label: "Urgent", editable: false }),
})

/** Validation of edits with a Standard Schema (Q2, Q7). Any compliant library works. */

export interface StandardIssue {
  message: string
  path?: ReadonlyArray<PropertyKey | { key: PropertyKey }>
}
export type StandardResult<O> =
  | { value: O; issues?: undefined }
  | { issues: ReadonlyArray<StandardIssue> }
export interface StandardSchema<O = unknown> {
  "~standard": {
    version: 1
    vendor: string
    validate(value: unknown): StandardResult<O> | Promise<StandardResult<O>>
  }
}

export type ValidationOutcome<O> = { ok: true; value: O } | { ok: false; issues: string[] }

const keyOf = (k: PropertyKey | { key: PropertyKey }): string =>
  String(typeof k === "object" ? k.key : k)

/** Validates `{...item, ...patch}`. Issues read `path: message`. */
export async function validatePatch<O>(
  schema: StandardSchema<O>,
  item: Record<string, unknown>,
  patch: Record<string, unknown>,
): Promise<ValidationOutcome<O>> {
  const result = await schema["~standard"].validate({ ...item, ...patch })
  if (result.issues) {
    return {
      ok: false,
      issues: result.issues.map((i) =>
        i.path?.length ? `${i.path.map(keyOf).join(".")}: ${i.message}` : i.message,
      ),
    }
  }
  return { ok: true, value: result.value }
}

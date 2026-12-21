/**
 * `Intl` formatters are costly to build and a view formats hundreds of cells: one is built for a
 * locale and its options, then reused.
 */

function reused<Options, Format>(
  make: (locale: string, options: Options) => Format,
): (locale: string, options: Options) => Format {
  const made = new Map<string, Format>()
  return (locale, options) => {
    const key = `${locale} ${JSON.stringify(options)}`
    let format = made.get(key)
    if (format === undefined) {
      format = make(locale, options)
      made.set(key, format)
    }
    return format
  }
}

export const dateFormat = reused(
  (locale, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, options),
)

export const numberFormat = reused(
  (locale, options: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale, options),
)

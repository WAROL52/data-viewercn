/** One choice among a few, as native radios: the arrows move between them. */
export function Segmented<T extends string>({
  label,
  name,
  value,
  options,
  onChange,
  titled,
}: {
  label: string
  name: string
  value: T
  options: readonly (readonly [T, string])[]
  onChange: (value: T) => void
  /** Shows the label, for a choice that its options don't explain. */
  titled?: boolean
}) {
  return (
    <fieldset className="segmented">
      <legend className={titled ? "segmented-title" : "sr-only"}>{label}</legend>
      {options.map(([option, text]) => (
        <label key={option}>
          <input
            type="radio"
            name={name}
            value={option}
            checked={option === value}
            onChange={() => onChange(option)}
          />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  )
}

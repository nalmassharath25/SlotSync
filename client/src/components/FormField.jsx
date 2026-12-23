export default function FormField({
  id,
  label,
  name,
  type = 'text',
  value,
  onChange,
  autoComplete,
  placeholder,
  minLength,
  maxLength,
  required = true,
  inputMode,
  helpText,
}) {
  const helpId = helpText ? `${id}-help` : undefined

  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input
        aria-describedby={helpId}
        autoComplete={autoComplete}
        id={id}
        inputMode={inputMode}
        maxLength={maxLength}
        minLength={minLength}
        name={name}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        type={type}
        value={value}
      />
      {helpText && <p className="field-help" id={helpId}>{helpText}</p>}
    </div>
  )
}

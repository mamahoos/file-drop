import type { InputHTMLAttributes } from "react";

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  describedBy?: string;
};

export function TextField({
  id,
  label,
  describedBy,
  className,
  ...props
}: TextFieldProps) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className={className}
        aria-describedby={describedBy}
        {...props}
      />
    </div>
  );
}

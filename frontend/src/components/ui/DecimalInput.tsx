import { useState, type ComponentProps } from "react";
import { decimalText, parseDecimal } from "../../utils/decimal";

type Props = Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "type" | "min" | "max" | "defaultValue"
> & {
  value?: number | string;
  min?: number;
  max: number;
  places?: number;
  onValue?: (value: string) => void;
};
export function DecimalInput({
  value = "",
  min = 0,
  max,
  places = 2,
  onValue,
  onBlur,
  ...props
}: Props) {
  // Keep intermediate text such as "0," while editing. Only pass validated decimal strings to calculations.
  const [draft, setDraft] = useState<string>();
  const text = draft ?? decimalText(Number.isNaN(value) ? "" : value);
  return (
    <input
      {...props}
      inputMode={places ? "decimal" : "numeric"}
      type="text"
      value={text}
      onChange={(e) => {
        const next = decimalText(e.target.value);
        const parsed = parseDecimal(next, places, min, max);
        e.target.setCustomValidity(parsed.error);
        setDraft(next);
        onValue?.(parsed.value);
      }}
      onBlur={(e) => {
        if (onValue && e.target.validity.valid) setDraft(undefined);
        onBlur?.(e);
      }}
    />
  );
}

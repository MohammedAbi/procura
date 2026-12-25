export function decimalText(value: string | number) {
  return String(value).replace(".", ",");
}
export function parseDecimal(
  text: string,
  places: number,
  min: number,
  max: number,
) {
  if (!text) return { value: "", error: "" };
  const value = text.replace(",", ".");
  if (
    !/^\d+(?:\.\d+)?$/.test(value) ||
    (value.split(".")[1]?.length ?? 0) > places
  )
    return {
      value: "",
      error:
        places === 0
          ? "Enter a whole number."
          : "Enter a number with up to " + places + " decimal places.",
    };
  if (Number(value) < min || Number(value) > max)
    return {
      value: "",
      error:
        "Enter a value between " +
        decimalText(min) +
        " and " +
        decimalText(max) +
        ".",
    };
  return { value: value.replace(/^0+(?=\d)/, ""), error: "" };
}

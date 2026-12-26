// Only pass descriptions that are already visible on the same external document.
export function lineSummary(descriptions: string[], limit = 4000) {
  const text = [
    ...new Set(descriptions.map((value) => value.trim()).filter(Boolean)),
  ].join("; ");
  return text.length <= limit ? text : "";
}
export function jobNumbers(text: string) {
  return [
    ...new Set(
      text
        .split(/[,;\n]/)
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ];
}

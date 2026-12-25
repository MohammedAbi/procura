// The control references this text via aria-describedby. Keep it out of the label's accessible name.
export function FieldHint({ id, children }: { id: string; children: string }) {
  return (
    <span
      id={id}
      aria-hidden="true"
      className="block text-support font-normal text-secondary leading-4 whitespace-normal"
    >
      {children}
    </span>
  );
}

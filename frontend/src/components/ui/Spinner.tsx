import { LoaderCircle } from "lucide-react";

type Props = {
  label: string;
  placement?: "inline" | "center" | "table";
};

export function Spinner({ label, placement = "inline" }: Props) {
  const inline = placement === "inline";
  return (
    <span
      role="status"
      className={
        inline
          ? "inline-flex shrink-0 align-middle text-secondary"
          : "flex w-full items-center justify-center text-secondary " +
            (placement === "table"
              ? "h-[calc(100%-36px)]"
              : "h-full min-h-12 flex-1")
      }
    >
      <LoaderCircle
        aria-hidden="true"
        size={inline ? 16 : 24}
        className="motion-safe:animate-spin"
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}

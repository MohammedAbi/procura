export function PlaceholderPage({ title }: { title: string }) {
  return (
    <section className="border border-line rounded-panel bg-surface">
      <title>{title} · Procura</title>
      <h1 className="border-b border-line px-4 py-3">{title}</h1>
      {title === "Help" ? (
        <div className="p-4">
          <button
            type="button"
            popoverTarget="help"
            className="h-button rounded-panel border border-strong bg-toolbar px-3 hover:bg-hover"
          >
            Navigation help
          </button>
          <aside
            popover="auto"
            id="help"
            className="m-auto max-w-xs rounded-panel border border-strong bg-surface p-4 text-ink"
          >
            <h2 className="font-semibold mb-2">Navigation help</h2>
            Use Tab to move between links and Enter to open a section. Press
            Escape to dismiss this guide.
          </aside>
        </div>
      ) : (
        <p className="p-4 text-secondary">This section is under development.</p>
      )}
    </section>
  );
}

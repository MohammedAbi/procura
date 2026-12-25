// Mount outside the active form so confirmation cannot submit the editor.
export function confirmAction(
  title: string,
  message: string,
  action = "Confirm",
  cancel = "Cancel",
): Promise<boolean> {
  const dialog = document.createElement("dialog");
  dialog.className =
    "m-auto w-[min(420px,94vw)] rounded-panel border border-strong bg-surface text-ink text-sm backdrop:bg-black/25";
  dialog.setAttribute("role", "alertdialog");
  const heading = document.createElement("h2");
  heading.id = crypto.randomUUID();
  heading.className = "border-b border-line bg-toolbar px-4 py-2 font-semibold";
  heading.textContent = title;
  dialog.setAttribute("aria-labelledby", heading.id);
  const description = document.createElement("p");
  description.id = crypto.randomUUID();
  description.className =
    "whitespace-pre-line wrap-anywhere p-4 max-h-[50dvh] overflow-auto";
  description.textContent = message;
  dialog.setAttribute("aria-describedby", description.id);
  const footer = document.createElement("div");
  footer.className =
    "flex flex-wrap justify-end gap-2 border-t border-line bg-toolbar px-4 py-2";
  const back = document.createElement("button");
  const proceed = document.createElement("button");
  for (const button of [back, proceed]) {
    button.type = "button";
    button.className =
      "min-h-8 rounded-panel border border-strong bg-surface px-3 hover:bg-hover";
  }
  back.textContent = cancel;
  back.autofocus = true;
  proceed.textContent = action;
  proceed.classList.add("font-semibold");
  footer.append(back, proceed);
  dialog.append(heading, description, footer);
  document.body.append(dialog);
  return new Promise((resolve) => {
    back.onclick = () => dialog.close();
    proceed.onclick = () => dialog.close("confirmed");
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirmed");
    };
    dialog.showModal();
  });
}
export function confirmDiscard(record: string) {
  return confirmAction(
    "Discard unsaved changes?",
    "Your changes to this " + record + " will be lost.",
    "Discard Changes",
    "Keep Editing",
  );
}

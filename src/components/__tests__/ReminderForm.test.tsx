import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { createReminder } from "../../lib/db/reminders";
import type { Reminder } from "../../lib/types";
import { ReminderForm } from "../ReminderForm";
import { ConfirmProvider } from "../ui/Confirm";
import { ToastProvider } from "../ui/Toast";

function renderForm(onSaved = vi.fn<(r: Reminder) => void>(), initial?: Reminder) {
  render(
    <MemoryRouter>
      <ToastProvider>
        <ConfirmProvider>
          <ReminderForm kind="reminder" initial={initial} onSaved={onSaved} />
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
  return onSaved;
}

describe("ReminderForm", () => {
  it("survives deselecting every weekday and refuses to save it", async () => {
    const onSaved = renderForm();
    await userEvent.type(screen.getByRole("textbox", { name: "Titel" }), "Müll");
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Art der Wiederholung" }),
      "weekly",
    );
    await userEvent.click(screen.getByRole("button", { name: "Mo" }));
    // The preview explains instead of crashing into the error boundary.
    expect(screen.getAllByText("Mindestens einen Wochentag wählen.").length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("button", { name: "Anlegen" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Mindestens einen Wochentag wählen.");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("keeps the last daily time", () => {
    renderForm();
    expect(screen.queryByRole("button", { name: /entfernen/ })).toBeNull();
  });

  it("starts counting now when an existing reminder becomes „Alle X Tage“", async () => {
    const existing = await createReminder({
      kind: "reminder",
      title: "Blumen",
      icon: "🪴",
      category: "home",
      color: "emerald",
      schedule: { type: "daily", times: ["09:00"] },
      streakSensitive: false,
      active: true,
    });
    const before = Date.now();
    const onSaved = renderForm(undefined, existing);
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Art der Wiederholung" }),
      "elapsed",
    );
    await userEvent.click(screen.getByRole("button", { name: "Speichern" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const { schedule } = onSaved.mock.calls[0]![0];
    expect(schedule.type === "elapsed" && schedule.lastDone).toBeGreaterThanOrEqual(before);
  });

  it("previews a never-done „Alle X Tage“ from its creation", () => {
    renderForm(undefined, {
      id: "r",
      kind: "reminder",
      title: "Blumen",
      icon: "🪴",
      category: "home",
      color: "emerald",
      schedule: { type: "elapsed", days: 7 },
      streakSensitive: false,
      active: true,
      createdAt: Date.now() - 10 * 24 * 60 * 60_000,
      updatedAt: 0,
    });
    expect(screen.getByText("vor 3 Tagen")).toBeInTheDocument();
  });
});

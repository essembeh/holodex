// Shared UI pieces: toast with an action, busy overlay, confirmation dialog.
import { t } from "./i18n.js";

const $ = (id) => document.getElementById(id);

let toastTimer = null;
let toastAction = null;

export function toast(message, { action, onAction, duration = 4000 } = {}) {
  clearTimeout(toastTimer);
  $("toast-message").textContent = message;
  const button = $("toast-action");
  button.hidden = !action;
  button.textContent = action ?? "";
  toastAction = onAction ?? null;
  $("toast").hidden = false;
  toastTimer = setTimeout(hideToast, duration);
}

export function hideToast() {
  clearTimeout(toastTimer);
  $("toast").hidden = true;
  toastAction = null;
}

$("toast-action").addEventListener("click", () => {
  const action = toastAction;
  hideToast();
  action?.();
});

export function busy(label) {
  $("busy-label").textContent = label ?? "";
  $("busy").hidden = label === null;
}

/**
 * Modal choice. buttons: [{ label, value, kind: "primary" | "danger" | undefined, action }].
 * action() runs inside the click, while it still counts as a user gesture (share, open a file picker).
 * Resolves with the value of the button clicked, or null if dismissed (Escape).
 */
export function choose(title, message, buttons) {
  const dialog = $("confirm");
  $("confirm-title").textContent = title;
  $("confirm-message").textContent = message;
  const actions = $("confirm-actions");
  actions.replaceChildren(
    ...buttons.map(({ label, value, kind, action }) => {
      const button = document.createElement("button");
      button.textContent = label;
      if (kind) button.className = kind;
      button.addEventListener("click", () => {
        action?.();
        dialog.close(value);
      });
      return button;
    }),
  );
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) =>
    dialog.addEventListener("close", () => resolve(dialog.returnValue || null), { once: true }),
  );
}

export const cancelButton = () => ({ label: t("common.cancel"), value: "", kind: "cancel" });

// Card gestures on Pointer Events (spec 001 §6.1): tap, drag after a long press (touch) or a move (mouse).
const LONG_PRESS_MS = 400;
const MOUSE_THRESHOLD = 5;
const TOUCH_SLOP = 10;

/**
 * Cards carry data-card; drop targets carry data-drop. Callbacks:
 * onTap(cardEl), onStart(cardEl), onOver(targetEl | null, event), onDrop(cardEl, targetEl | null, event), onEnd().
 */
export function setupDrag({ onTap, onStart, onOver, onDrop, onEnd }) {
  let pending = null; // { el, x, y, id, touch, timer }
  let drag = null; // { el, ghost, dx, dy, target }

  const targetAt = (x, y) => document.elementFromPoint(x, y)?.closest("[data-drop]") ?? null;

  function start(event) {
    const { el } = pending;
    clearTimeout(pending.timer);
    pending = null;
    const rect = el.getBoundingClientRect();
    const ghost = el.cloneNode(true);
    ghost.classList.add("drag-ghost");
    Object.assign(ghost.style, { width: `${rect.width}px`, height: `${rect.height}px` });
    document.body.append(ghost);
    drag = { el, ghost, dx: event.clientX - rect.left, dy: event.clientY - rect.top, target: null };
    el.classList.add("drag-source");
    navigator.vibrate?.(30);
    onStart(el);
    move(event);
  }

  function move(event) {
    const { ghost, dx, dy } = drag;
    ghost.style.transform = `translate(${event.clientX - dx}px, ${event.clientY - dy}px) scale(1.05)`;
    const target = targetAt(event.clientX, event.clientY);
    if (target !== drag.target) {
      drag.target?.classList.remove("drop-over");
      target?.classList.add("drop-over");
      drag.target = target;
    }
    onOver(target, event);
  }

  function finish(event, cancelled) {
    if (pending) clearTimeout(pending.timer);
    if (drag) {
      const { el, ghost, target } = drag;
      ghost.remove();
      el.classList.remove("drag-source");
      target?.classList.remove("drop-over");
      drag = null;
      if (!cancelled) onDrop(el, target ?? targetAt(event.clientX, event.clientY), event);
      onEnd();
    }
    pending = null;
  }

  document.addEventListener("pointerdown", (event) => {
    const el = event.target.closest?.("[data-card]");
    if (!el || event.button !== 0 || drag) return;
    const touch = event.pointerType !== "mouse";
    pending = { el, x: event.clientX, y: event.clientY, id: event.pointerId, touch };
    if (touch) pending.timer = setTimeout(() => pending && start(event), LONG_PRESS_MS);
  });

  document.addEventListener("pointermove", (event) => {
    if (drag) return move(event);
    if (!pending || event.pointerId !== pending.id) return;
    const distance = Math.hypot(event.clientX - pending.x, event.clientY - pending.y);
    if (pending.touch) {
      // Moving before the long press: a scroll or a swipe, not a drag
      if (distance > TOUCH_SLOP) {
        clearTimeout(pending.timer);
        pending = null;
      }
    } else if (distance > MOUSE_THRESHOLD) start(event);
  });

  document.addEventListener("pointerup", (event) => {
    if (pending && !drag && event.pointerId === pending.id) {
      const { el } = pending;
      finish(event, true);
      return onTap(el);
    }
    finish(event, false);
  });
  document.addEventListener("pointercancel", (event) => finish(event, true));

  // Once a drag runs, the finger must not scroll the page or the tray
  document.addEventListener("touchmove", (event) => drag && event.preventDefault(), { passive: false });
  // WebKit starts a native HTML drag of the card, which stops the pointer events
  document.addEventListener("dragstart", (event) => event.target.closest?.("[data-card]") && event.preventDefault());
  // Long press opens the context menu on Android, the image callout on iOS
  document.addEventListener("contextmenu", (event) => event.target.closest?.("[data-card]") && event.preventDefault());

  return { isDragging: () => !!drag };
}

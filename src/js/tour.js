// First-visit tutorial: a few steps, each one spotlighting an element of the page (spec 001 §5.1)
import { t } from "./i18n.js";

// steps: [{ target: () => Element | Element[] | null, title, text }]; resolves when skipped or done
export function tour(steps) {
  return new Promise((resolve) => {
    const root = document.createElement("div");
    root.className = "tour";
    root.innerHTML = `<div class="tour-spot"></div>
      <div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title">
        <h3 id="tour-title"></h3><p></p>
        <footer><button class="tour-skip"></button><span class="tour-count"></span>
        <button class="tour-next primary"></button></footer>
      </div>`;
    const spot = root.querySelector(".tour-spot");
    const card = root.querySelector(".tour-card");
    let index = 0;

    function place() {
      const targets = [steps[index].target?.() ?? []].flat().filter((node) => node?.offsetParent);
      root.classList.toggle("no-target", !targets.length);
      card.style.top = card.style.bottom = "";
      if (!targets.length) return;
      // Several targets: the box around all of them; one: its own rounding
      const rects = targets.map((node) => node.getBoundingClientRect());
      const left = Math.min(...rects.map((r) => r.left));
      const top = Math.min(...rects.map((r) => r.top));
      const rect = {
        left,
        top,
        width: Math.max(...rects.map((r) => r.right)) - left,
        height: Math.max(...rects.map((r) => r.bottom)) - top,
      };
      rect.bottom = rect.top + rect.height;
      spot.style.borderRadius = targets.length === 1 ? getComputedStyle(targets[0]).borderRadius : "";
      const pad = 6;
      Object.assign(spot.style, {
        left: `${rect.left - pad}px`,
        top: `${rect.top - pad}px`,
        width: `${rect.width + 2 * pad}px`,
        height: `${rect.height + 2 * pad}px`,
      });
      // The card on the side of the target with the most room
      if (rect.top + rect.height / 2 > innerHeight / 2) card.style.bottom = `${innerHeight - rect.top + 16}px`;
      else card.style.top = `${Math.min(rect.bottom + 16, innerHeight - card.offsetHeight - 12)}px`;
    }

    function show() {
      const step = steps[index];
      const last = index === steps.length - 1;
      card.querySelector("h3").textContent = step.title;
      card.querySelector("p").textContent = step.text;
      card.querySelector(".tour-count").textContent = t("tour.count", { n: index + 1, total: steps.length });
      card.querySelector(".tour-skip").textContent = t("tour.skip");
      card.querySelector(".tour-skip").hidden = last;
      card.querySelector(".tour-next").textContent = last ? t("tour.done") : t("tour.next");
      place();
      card.querySelector(".tour-next").focus();
    }

    function close() {
      root.remove();
      removeEventListener("resize", place);
      removeEventListener("keydown", onKey);
      resolve();
    }
    function onKey(event) {
      if (event.key === "Escape") close();
    }

    card.querySelector(".tour-skip").addEventListener("click", close);
    card.querySelector(".tour-next").addEventListener("click", () => {
      if (index === steps.length - 1) return close();
      index++;
      show();
    });
    addEventListener("resize", place);
    addEventListener("keydown", onKey);
    document.body.append(root);
    show();
  });
}

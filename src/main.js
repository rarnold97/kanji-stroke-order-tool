import "./styles.css";
import { createAppController } from "./app.js";
import { createKanjiLoader } from "./kanjivg.js";
import { mountUI } from "./ui.js";

const root = document.querySelector("#app");
let controller;
let startupError;
const runWithController = (action) => {
  if (controller) return action(controller);
  ui.showValidation(startupError?.message ?? "Visualizer is still loading.");
  return undefined;
};
const ui = mountUI(root, {
  onSubmit: (text) => runWithController((activeController) => {
    ui.showValidation("");
    return activeController.submit(text)
      .catch((error) => ui.showValidation(error.message));
  }),
  onSelect: (index) => runWithController(
    (activeController) => activeController.select(index),
  ),
  onPrevious: () => runWithController((activeController) => activeController.previous()),
  onTogglePlay: () => runWithController((activeController) => activeController.togglePlay()),
  onNext: () => runWithController((activeController) => activeController.next()),
});
ui.setPhrase("今回");

try {
  const response = await fetch("./joyo.json");
  if (!response.ok) throw new Error("Jōyō manifest could not be loaded.");
  const manifest = await response.json();
  const loader = createKanjiLoader({
    joyoSet: new Set(manifest.kanji),
    localBase: "./kanji",
  });
  controller = createAppController({ loader, onChange: ui.render });
  await controller.submit("今回");
  addEventListener("beforeunload", () => {
    controller.dispose();
    ui.destroy();
  }, { once: true });
} catch (error) {
  startupError = error;
  ui.showValidation(error.message);
}

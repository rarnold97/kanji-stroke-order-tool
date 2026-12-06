import "./styles.css";
import { createAppController } from "./app.js";
import { createKanjiLoader } from "./kanjivg.js";
import { mountUI } from "./ui.js";
import { createTranslationApi, createTranslationController } from "./translation.js";
import { mountTranslationUI } from "./translation-ui.js";

const root = document.querySelector("#app");
let controller;
let translationController;
let startupError;
const runWithController = (action) => {
  if (controller) return action(controller);
  ui.showValidation(startupError?.message ?? "Visualizer is still loading.");
  return undefined;
};
const ui = mountUI(root, {
  onSubmit: (text) => runWithController((activeController) => {
    translationController?.manualSubmitted();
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
const translationUI = mountTranslationUI(ui.translationRoot, {
  onTranslate: (text) => {
    if (translationController) return translationController.submit(text);
    ui.showValidation(startupError?.message ?? "Visualizer is still loading.");
    return undefined;
  },
  onSourceEdit: (text) => translationController?.setSource(text),
  onSelect: (index) => translationController?.select(index),
});
addEventListener("beforeunload", () => {
  translationController?.dispose();
  controller?.dispose();
  translationUI.destroy();
  ui.destroy();
}, { once: true });

try {
  const response = await fetch("./joyo.json");
  if (!response.ok) throw new Error("Jōyō manifest could not be loaded.");
  const manifest = await response.json();
  const loader = createKanjiLoader({
    joyoSet: new Set(manifest.kanji),
    localBase: "./kanji",
  });
  controller = createAppController({ loader, onChange: (state) => {
    ui.render(state);
    translationUI.renderPlayer(state);
  } });
  translationController = createTranslationController({ player: controller, api: createTranslationApi(), onChange: translationUI.render });
  translationUI.render(translationController.getState());
  translationController.checkStatus();
  await controller.submit("今回");
} catch (error) {
  startupError = error;
  ui.showValidation(error.message);
}

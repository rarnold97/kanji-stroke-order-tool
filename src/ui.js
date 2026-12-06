import { getPhraseProgress } from "./player.js";
import licenseUrl from "../LICENSES/KanjiVG-CC-BY-SA-3.0.txt?url";

const SVG_NS = "http://www.w3.org/2000/svg";

export const ERROR_COPY = {
  "missing-local": "Bundled stroke data is missing.",
  "offline-fallback": "Not bundled and currently offline.",
  "not-found": "No stroke data available.",
  "invalid-svg": "Stroke data could not be read.",
  network: "Stroke data could not be loaded.",
};

export function mountUI(root, callbacks) {
  root.innerHTML = `
    <header>
      <h1>Kanji Stroke Visualizer</h1>
      <p>Enter a Japanese phrase and play each stroke in order.</p>
    </header>
    <div class="translation-root"></div>
    <form class="phrase-form">
      <label for="phrase">Japanese phrase</label>
      <div class="input-row">
        <input id="phrase" name="phrase" lang="ja" aria-describedby="validation">
        <button type="submit">Visualize</button>
      </div>
      <p id="validation" class="validation" role="alert"></p>
    </form>
    <div class="character-list" role="group" aria-label="Phrase characters" aria-live="polite" aria-busy="false"></div>
    <section class="stage" aria-label="Stroke visualizer">
      <svg viewBox="0 0 109 109" role="img" aria-labelledby="stroke-title stroke-desc">
        <title id="stroke-title">Stroke order</title>
        <desc id="stroke-desc">Completed, active, and future strokes for the selected character.</desc>
        <path class="guide" d="M5 54.5H104 M54.5 5V104"></path>
        <g class="strokes"></g>
        <g class="start-marker" hidden><circle r="5"></circle><text></text></g>
      </svg>
      <p class="character-error" role="status"></p>
    </section>
    <p class="progress" aria-live="polite"></p>
    <div class="controls" role="group" aria-label="Stroke controls">
      <button type="button" data-action="previous" disabled>Previous</button>
      <button type="button" data-action="play" disabled>Play</button>
      <button type="button" data-action="next" disabled>Next</button>
    </div>
    <footer>Stroke data: <a href="https://kanjivg.tagaini.net/">KanjiVG r20250816</a> · <a class="license-link">CC BY-SA 3.0</a></footer>`;

  const phrase = root.querySelector("#phrase");
  const characterList = root.querySelector(".character-list");
  const svg = root.querySelector(".stage svg");
  const strokeGroup = root.querySelector(".strokes");
  const startMarker = root.querySelector(".start-marker");
  const characterError = root.querySelector(".character-error");
  const progress = root.querySelector(".progress");
  const previousButton = root.querySelector('[data-action="previous"]');
  const playButton = root.querySelector('[data-action="play"]');
  const nextButton = root.querySelector('[data-action="next"]');
  root.querySelector(".license-link").setAttribute("href", licenseUrl);
  let animationFrame = null;
  let renderedCharacterIndex = -1;
  let renderedData = null;
  let renderedStatus;
  let renderedStrokeIndex = -1;
  let previousPlaying = false;
  let characterPresentationKeys = [];

  const cancelActiveAnimation = () => {
    if (animationFrame === null) return;
    globalThis.cancelAnimationFrame?.(animationFrame);
    animationFrame = null;
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    callbacks.onSubmit(phrase.value);
  };
  const handleCharacterClick = (event) => {
    const button = event.target.closest("[data-character-index]");
    if (button && !button.disabled) callbacks.onSelect(Number(button.dataset.characterIndex));
  };

  root.querySelector(".phrase-form").addEventListener("submit", handleSubmit);
  characterList.addEventListener("click", handleCharacterClick);
  previousButton.addEventListener("click", callbacks.onPrevious);
  playButton.addEventListener("click", callbacks.onTogglePlay);
  nextButton.addEventListener("click", callbacks.onNext);

  const setText = (element, value) => {
    if (element.textContent !== value) element.textContent = value;
  };

  const updateCharacterList = (state) => {
    const busy = String(state.entries.some((entry) => entry.status === "loading"));
    if (busy === "true" && characterList.getAttribute("aria-busy") !== busy) {
      characterList.setAttribute("aria-busy", busy);
    }

    for (const [index, entry] of state.entries.entries()) {
      let button = characterList.children[index];
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        characterList.append(button);
      }

      const presentationKey = JSON.stringify([
        entry.glyph,
        entry.status,
        entry.error?.code ?? null,
      ]);
      if (characterPresentationKeys[index] !== presentationKey) {
        const content = [document.createTextNode(entry.glyph)];
        if (entry.status !== "ready") {
          const status = document.createElement("span");
          status.className = "character-status";
          status.textContent = entry.status === "loading"
            ? "Loading…"
            : ERROR_COPY[entry.error?.code] ?? "Stroke data could not be loaded.";
          content.push(status);
        }
        button.replaceChildren(...content);
        characterPresentationKeys[index] = presentationKey;
      }

      const characterIndex = String(index);
      const pressed = String(index === state.characterIndex);
      if (button.dataset.characterIndex !== characterIndex) {
        button.dataset.characterIndex = characterIndex;
      }
      if (button.dataset.status !== entry.status) button.dataset.status = entry.status;
      if (button.disabled !== (entry.status !== "ready")) {
        button.disabled = entry.status !== "ready";
      }
      if (button.getAttribute("aria-pressed") !== pressed) {
        button.setAttribute("aria-pressed", pressed);
      }
    }

    while (characterList.children.length > state.entries.length) {
      characterList.lastElementChild.remove();
    }
    characterPresentationKeys.length = state.entries.length;
    if (busy === "false" && characterList.getAttribute("aria-busy") !== busy) {
      characterList.setAttribute("aria-busy", busy);
    }
  };

  const animateActiveStroke = () => {
    const activePath = strokeGroup.querySelector(".stroke.active");
    const reduceMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      ?? false;
    if (
      !activePath
      || reduceMotion
      || typeof activePath.getTotalLength !== "function"
      || typeof globalThis.requestAnimationFrame !== "function"
    ) return;

    cancelActiveAnimation();
    const length = activePath.getTotalLength();
    const inlineTransition = activePath.style.transition;
    activePath.style.transition = "none";
    activePath.style.strokeDasharray = String(length);
    activePath.style.strokeDashoffset = String(length);
    void globalThis.getComputedStyle?.(activePath)?.strokeDashoffset;
    activePath.style.transition = inlineTransition;
    animationFrame = globalThis.requestAnimationFrame(() => {
      animationFrame = null;
      activePath.style.strokeDashoffset = "0";
    });
  };

  function render(state) {
    updateCharacterList(state);

    const active = state.entries[state.characterIndex];
    const activeReady = active?.status === "ready";
    const visualChanged = renderedCharacterIndex !== state.characterIndex
      || renderedStatus !== active?.status
      || (activeReady && (
        renderedData !== active.data
        || renderedStrokeIndex !== state.strokeIndex
      ));

    if (visualChanged) {
      cancelActiveAnimation();
      strokeGroup.replaceChildren();
      startMarker.setAttribute("hidden", "");

      if (activeReady) {
        svg.setAttribute("viewBox", active.data.viewBox);
        active.data.strokes.forEach((stroke, index) => {
          const path = document.createElementNS(SVG_NS, "path");
          path.setAttribute("d", stroke.path);
          const status = index < state.strokeIndex
            ? "done"
            : index === state.strokeIndex ? "active" : "future";
          path.setAttribute("class", `stroke ${status}`);
          strokeGroup.append(path);
        });

        const currentStroke = active.data.strokes[state.strokeIndex];
        if (currentStroke) {
          const [x, y] = currentStroke.start;
          startMarker.setAttribute("transform", `translate(${x} ${y})`);
          setText(startMarker.querySelector("text"), String(state.strokeIndex + 1));
          startMarker.removeAttribute("hidden");
        }
      }
    }

    const phraseProgress = getPhraseProgress(state);
    let progressCopy = "";
    if (activeReady) {
      const sourceCopy = active.source === "remote" ? " · online fallback" : "";
      progressCopy = `${active.glyph} — stroke ${state.strokeIndex + 1} of ${active.data.strokes.length} · phrase stroke ${phraseProgress.current} of ${phraseProgress.total}${sourceCopy}`;
    }
    setText(progress, progressCopy);
    const errorCopy = active?.status === "error"
      ? ERROR_COPY[active.error?.code] ?? "Stroke data could not be loaded."
      : "";
    setText(characterError, errorCopy);

    const playLabel = state.playing ? "Pause" : "Play";
    setText(playButton, playLabel);
    const playAriaLabel = `${playLabel} stroke order`;
    if (playButton.getAttribute("aria-label") !== playAriaLabel) {
      playButton.setAttribute("aria-label", playAriaLabel);
    }

    const controlsDisabled = state.entries.some((entry) => entry.status === "loading")
      || phraseProgress.total === 0;
    for (const button of [previousButton, playButton, nextButton]) {
      if (button.disabled !== controlsDisabled) button.disabled = controlsDisabled;
    }

    const playStarted = state.playing && !previousPlaying;
    if (activeReady && (visualChanged || playStarted)) animateActiveStroke();

    renderedCharacterIndex = state.characterIndex;
    renderedData = activeReady ? active.data : null;
    renderedStatus = active?.status;
    renderedStrokeIndex = activeReady ? state.strokeIndex : -1;
    previousPlaying = state.playing;
  }

  return {
    render,
    translationRoot: root.querySelector(".translation-root"),
    setPhrase(value) {
      phrase.value = value;
    },
    getPhrase() {
      return phrase.value;
    },
    showValidation(message) {
      root.querySelector(".validation").textContent = message ?? "";
    },
    destroy() {
      cancelActiveAnimation();
      root.querySelector(".phrase-form").removeEventListener("submit", handleSubmit);
      characterList.removeEventListener("click", handleCharacterClick);
      previousButton.removeEventListener("click", callbacks.onPrevious);
      playButton.removeEventListener("click", callbacks.onTogglePlay);
      nextButton.removeEventListener("click", callbacks.onNext);
    },
  };
}

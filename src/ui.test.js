import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ERROR_COPY, mountUI } from "./ui.js";

const styles = readFileSync("src/styles.css", "utf8");

const data = {
  glyph: "今",
  viewBox: "0 0 109 109",
  strokes: [
    { path: "M1,2L3,4", start: [1, 2] },
    { path: "M5,6L7,8", start: [5, 6] },
  ],
};

function readyState() {
  return {
    entries: [{ glyph: "今", status: "ready", source: "local", data }],
    characterIndex: 0,
    strokeIndex: 0,
    playing: false,
  };
}

function callbacks(overrides = {}) {
  return {
    onSubmit: vi.fn(),
    onSelect: vi.fn(),
    onPrevious: vi.fn(),
    onTogglePlay: vi.fn(),
    onNext: vi.fn(),
    ...overrides,
  };
}

describe("mountUI", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete SVGElement.prototype.getTotalLength;
    document.body.replaceChildren();
  });

  it("shows KanjiVG attribution and license", () => {
    const root = document.createElement("div");
    mountUI(root, callbacks());

    const link = root.querySelector('a[href="https://kanjivg.tagaini.net/"]');
    const licenseLink = [...root.querySelectorAll("footer a")]
      .find((anchor) => anchor.textContent === "CC BY-SA 3.0");
    expect(link?.textContent).toContain("KanjiVG");
    expect(licenseLink).toBeTruthy();
    expect(licenseLink.getAttribute("href")).toMatch(
      /KanjiVG-CC-BY-SA-3\.0(?:-[A-Za-z0-9_-]+)?\.txt$/u,
    );
  });

  it("initializes playback controls disabled", () => {
    const root = document.createElement("div");
    mountUI(root, callbacks());

    const controls = [...root.querySelectorAll("[data-action]")];
    expect(controls).toHaveLength(3);
    expect(controls.every((button) => button.disabled)).toBe(true);
  });

  it.each([
    ["loading-only", [{ glyph: "今", status: "loading" }], true],
    [
      "partially loaded",
      [
        { glyph: "今", status: "ready", source: "local", data },
        { glyph: "回", status: "loading" },
      ],
      true,
    ],
    [
      "all unavailable",
      [
        { glyph: "今", status: "error", error: { code: "missing-local" } },
        { glyph: "回", status: "error", error: { code: "network" } },
      ],
      true,
    ],
    [
      "settled with a playable character",
      [
        { glyph: "今", status: "ready", source: "local", data },
        { glyph: "外", status: "error", error: { code: "not-found" } },
      ],
      false,
    ],
  ])("derives control availability when the phrase is %s", (_label, entries, disabled) => {
    const root = document.createElement("div");
    const ui = mountUI(root, callbacks());

    ui.render({ entries, characterIndex: 0, strokeIndex: 0, playing: false });

    expect(
      [...root.querySelectorAll("[data-action]")].every((button) => button.disabled === disabled),
    ).toBe(true);
  });

  it("submits the entered phrase", () => {
    const root = document.createElement("div");
    const onSubmit = vi.fn();
    const ui = mountUI(root, callbacks({ onSubmit }));

    ui.setPhrase("今回");
    root.querySelector("form").dispatchEvent(
      new SubmitEvent("submit", { bubbles: true, cancelable: true }),
    );

    expect(onSubmit).toHaveBeenCalledWith("今回");
  });

  it("renders strokes without copying source SVG markup", () => {
    const root = document.createElement("div");
    const ui = mountUI(root, callbacks());
    const state = readyState();
    state.entries[0].glyph = '<img src=x onerror="alert(1)">';
    state.entries[0].data = {
      ...data,
      viewBox: '0 0 109 109" onload="alert(1)',
      strokes: [
        { path: 'M1,2L3,4"><script>alert(1)</script>', start: [1, 2] },
        data.strokes[1],
      ],
    };

    ui.render(state);

    expect(root.querySelectorAll(".stroke")).toHaveLength(2);
    expect(root.querySelector(".stroke.active").getAttribute("d")).toBe(
      'M1,2L3,4"><script>alert(1)</script>',
    );
    expect(root.querySelector("[data-character-index]").textContent).toBe(
      '<img src=x onerror="alert(1)">',
    );
    expect(root.querySelector("img")).toBeNull();
    expect(root.querySelector("script")).toBeNull();
  });

  it("shows and disables an unavailable character", () => {
    const root = document.createElement("div");
    const ui = mountUI(root, callbacks());

    ui.render({
      entries: [{ glyph: "𠮷", status: "error", error: { code: "offline-fallback" } }],
      characterIndex: 0,
      strokeIndex: 0,
      playing: false,
    });

    expect(root.querySelector("[data-character-index]").disabled).toBe(true);
    expect(root.textContent).toContain("Not bundled and currently offline.");
  });

  it("keeps loading and error status visible when another character is selected", () => {
    const root = document.createElement("div");
    const ui = mountUI(root, callbacks());

    ui.render({
      entries: [
        { glyph: "今", status: "ready", source: "local", data },
        { glyph: "回", status: "loading" },
        { glyph: "外", status: "error", error: { code: "not-found" } },
      ],
      characterIndex: 0,
      strokeIndex: 0,
      playing: false,
    });

    const buttons = [...root.querySelectorAll("[data-character-index]")];
    expect(buttons[1].textContent).toContain("Loading");
    expect(buttons[1].disabled).toBe(true);
    expect(buttons[2].textContent).toContain("No stroke data available.");
    expect(buttons[2].disabled).toBe(true);
  });

  it("announces phrase status politely and marks the character list busy", () => {
    const root = document.createElement("div");
    const ui = mountUI(root, callbacks());

    ui.render({
      entries: [
        { glyph: "今", status: "ready", source: "local", data },
        { glyph: "回", status: "loading" },
        { glyph: "外", status: "error", error: { code: "not-found" } },
      ],
      characterIndex: 0,
      strokeIndex: 0,
      playing: false,
    });

    const characterList = root.querySelector(".character-list");
    expect(characterList.getAttribute("aria-live")).toBe("polite");
    expect(characterList.getAttribute("aria-busy")).toBe("true");
    expect(characterList.textContent).toContain("Loading");
    expect(characterList.textContent).toContain("No stroke data available.");

    ui.render({
      entries: [{ glyph: "今", status: "ready", source: "local", data }],
      characterIndex: 0,
      strokeIndex: 0,
      playing: false,
    });

    expect(characterList.getAttribute("aria-busy")).toBe("false");
  });

  it("clears the live region busy state after its final status update", () => {
    const root = document.createElement("div");
    const ui = mountUI(root, callbacks());
    ui.render({
      entries: [{ glyph: "今", status: "loading" }],
      characterIndex: 0,
      strokeIndex: 0,
      playing: false,
    });
    const characterList = root.querySelector(".character-list");
    const observer = new MutationObserver(() => {});
    observer.observe(characterList, {
      attributes: true,
      attributeFilter: ["aria-busy"],
      childList: true,
      characterData: true,
      subtree: true,
    });

    ui.render(readyState());

    const records = observer.takeRecords();
    observer.disconnect();
    expect(records.some((record) => record.type === "childList")).toBe(true);
    expect(records.at(-1).type).toBe("attributes");
    expect(records.at(-1).attributeName).toBe("aria-busy");
    expect(characterList.getAttribute("aria-busy")).toBe("false");
  });

  it("routes character selection and stroke controls", () => {
    const root = document.createElement("div");
    const handlers = callbacks();
    const ui = mountUI(root, handlers);
    ui.render(readyState());

    root.querySelector("[data-character-index]").click();
    root.querySelector('[data-action="previous"]').click();
    root.querySelector('[data-action="play"]').click();
    root.querySelector('[data-action="next"]').click();

    expect(handlers.onSelect).toHaveBeenCalledWith(0);
    expect(handlers.onPrevious).toHaveBeenCalledOnce();
    expect(handlers.onTogglePlay).toHaveBeenCalledOnce();
    expect(handlers.onNext).toHaveBeenCalledOnce();
  });

  it("restores focus to an enabled character after selection rerenders", () => {
    const root = document.body.appendChild(document.createElement("div"));
    const handlers = callbacks();
    const ui = mountUI(root, handlers);
    const state = {
      entries: [
        { glyph: "今", status: "ready", source: "local", data },
        { glyph: "回", status: "ready", source: "local", data: { ...data, glyph: "回" } },
      ],
      characterIndex: 0,
      strokeIndex: 0,
      playing: false,
    };
    ui.render(state);
    const secondCharacter = root.querySelector('[data-character-index="1"]');

    secondCharacter.focus();
    secondCharacter.click();
    ui.render({ ...state, characterIndex: 1 });

    const rerenderedCharacter = root.querySelector('[data-character-index="1"]');
    expect(handlers.onSelect).toHaveBeenCalledWith(1);
    expect(rerenderedCharacter.disabled).toBe(false);
    expect(document.activeElement).toBe(rerenderedCharacter);
  });

  it("uses a stronger theme-aware boundary for enabled controls", () => {
    expect(styles).toContain(
      "--control-border: color-mix(in srgb, CanvasText 55%, Canvas);",
    );
    expect(styles).toContain(
      "button:not(:disabled), input:not(:disabled) { border-color: var(--control-border); }",
    );
  });

  it("renders selected state, progress, and marker geometry", () => {
    const root = document.createElement("div");
    const ui = mountUI(root, callbacks());

    ui.render(readyState());

    expect(root.querySelector(".progress").textContent).toContain("今 — stroke 1 of 2");
    expect(root.querySelector(".progress").textContent).toContain("phrase stroke 1 of 2");
    expect(root.querySelector(".start-marker").getAttribute("transform")).toBe("translate(1 2)");
    expect(root.querySelector(".start-marker text").textContent).toBe("1");
    expect(root.querySelector("[data-character-index]").getAttribute("aria-pressed")).toBe("true");
    expect(root.querySelector('[data-action="play"]').getAttribute("aria-label")).toBe("Play stroke order");
  });

  it("exposes pause state through text and an accessible label", () => {
    const root = document.createElement("div");
    const ui = mountUI(root, callbacks());

    ui.render({ ...readyState(), playing: true });

    const play = root.querySelector('[data-action="play"]');
    expect(play.textContent).toBe("Pause");
    expect(play.getAttribute("aria-label")).toBe("Pause stroke order");
  });

  it("identifies the online fallback source", () => {
    const root = document.createElement("div");
    const ui = mountUI(root, callbacks());
    const state = readyState();
    state.entries[0].source = "remote";

    ui.render(state);

    expect(root.querySelector(".progress").textContent).toContain("online fallback");
  });

  it.each(Object.entries(ERROR_COPY))("maps %s to exact user copy", (code, message) => {
    const root = document.createElement("div");
    const ui = mountUI(root, callbacks());

    ui.render({
      entries: [{ glyph: "外", status: "error", error: { code } }],
      characterIndex: 0,
      strokeIndex: 0,
      playing: false,
    });

    expect(root.querySelector(".character-error").textContent).toBe(message);
  });

  it("animates the active stroke from its measured length", () => {
    const root = document.createElement("div");
    const frame = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    vi.stubGlobal("requestAnimationFrame", frame);
    SVGElement.prototype.getTotalLength = vi.fn(() => 42);
    const ui = mountUI(root, callbacks());

    ui.render(readyState());

    const activePath = root.querySelector(".stroke.active");
    expect(activePath.style.strokeDasharray).toBe("42");
    expect(activePath.style.strokeDashoffset).toBe("42");
    expect(frame).toHaveBeenCalledOnce();
    frame.mock.calls[0][0]();
    expect(activePath.style.strokeDashoffset).toBe("0");
  });

  it("retains the active stroke and animation when another character resolves", () => {
    const root = document.createElement("div");
    const frame = vi.fn(() => 17);
    const cancelFrame = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    vi.stubGlobal("requestAnimationFrame", frame);
    vi.stubGlobal("cancelAnimationFrame", cancelFrame);
    SVGElement.prototype.getTotalLength = vi.fn(() => 42);
    const ui = mountUI(root, callbacks());
    const initial = {
      entries: [
        { glyph: "今", status: "ready", source: "local", data },
        { glyph: "回", status: "loading" },
      ],
      characterIndex: 0,
      strokeIndex: 0,
      playing: false,
    };

    ui.render(initial);
    const activePath = root.querySelector(".stroke.active");
    const activeButton = root.querySelector('[data-character-index="0"]');
    const resolvingButton = root.querySelector('[data-character-index="1"]');

    ui.render({
      ...initial,
      entries: [
        initial.entries[0],
        { glyph: "回", status: "ready", source: "local", data: { ...data, glyph: "回" } },
      ],
    });

    expect(root.querySelector(".stroke.active")).toBe(activePath);
    expect(root.querySelector('[data-character-index="0"]')).toBe(activeButton);
    expect(root.querySelector('[data-character-index="1"]')).toBe(resolvingButton);
    expect(root.querySelector(".progress").textContent).toContain("phrase stroke 1 of 4");
    expect(frame).toHaveBeenCalledOnce();
    expect(cancelFrame).not.toHaveBeenCalled();
  });

  it("does not rebuild or reanimate the current stroke when playback pauses", () => {
    const root = document.createElement("div");
    const frame = vi.fn(() => 17);
    const cancelFrame = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    vi.stubGlobal("requestAnimationFrame", frame);
    vi.stubGlobal("cancelAnimationFrame", cancelFrame);
    SVGElement.prototype.getTotalLength = vi.fn(() => 42);
    const ui = mountUI(root, callbacks());

    ui.render({ ...readyState(), playing: true });
    const activePath = root.querySelector(".stroke.active");
    const characterButton = root.querySelector("[data-character-index]");
    ui.render({ ...readyState(), playing: false });

    expect(root.querySelector(".stroke.active")).toBe(activePath);
    expect(root.querySelector("[data-character-index]")).toBe(characterButton);
    expect(frame).toHaveBeenCalledOnce();
    expect(cancelFrame).not.toHaveBeenCalled();
    expect(root.querySelector('[data-action="play"]').textContent).toBe("Play");
  });

  it("replays the retained current stroke on an intentional Play transition", () => {
    const root = document.createElement("div");
    const frame = vi.fn(() => 17);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    vi.stubGlobal("requestAnimationFrame", frame);
    SVGElement.prototype.getTotalLength = vi.fn(() => 42);
    const ui = mountUI(root, callbacks());

    ui.render(readyState());
    const activePath = root.querySelector(".stroke.active");
    ui.render({ ...readyState(), playing: true });

    expect(root.querySelector(".stroke.active")).toBe(activePath);
    expect(frame).toHaveBeenCalledTimes(2);
  });

  it("commits the retained stroke start before scheduling its Play replay", () => {
    const root = document.createElement("div");
    const queuedFrames = [];
    const frame = vi.fn((callback) => {
      queuedFrames.push(callback);
      return queuedFrames.length;
    });
    const committedTransitions = [];
    const computedStyle = vi.fn((path) => {
      committedTransitions.push(path.style.transition);
      return { strokeDashoffset: path.style.strokeDashoffset };
    });
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    vi.stubGlobal("requestAnimationFrame", frame);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.stubGlobal("getComputedStyle", computedStyle);
    SVGElement.prototype.getTotalLength = vi.fn(() => 42);
    const ui = mountUI(root, callbacks());

    ui.render(readyState());
    queuedFrames.shift()();
    computedStyle.mockClear();
    committedTransitions.length = 0;
    frame.mockClear();

    ui.render({ ...readyState(), playing: true });

    const activePath = root.querySelector(".stroke.active");
    expect(computedStyle).toHaveBeenCalledWith(activePath);
    expect(committedTransitions).toEqual(["none"]);
    expect(activePath.style.strokeDashoffset).toBe("42");
    expect(activePath.style.transition).toBe("");
    expect(frame).toHaveBeenCalledOnce();
    queuedFrames.shift()();
    expect(activePath.style.strokeDashoffset).toBe("0");
  });

  it("does not animate the active stroke when reduced motion is preferred", () => {
    const root = document.createElement("div");
    const frame = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    vi.stubGlobal("requestAnimationFrame", frame);
    SVGElement.prototype.getTotalLength = vi.fn(() => 42);
    const ui = mountUI(root, callbacks());

    ui.render(readyState());

    expect(root.querySelector(".stroke.active").style.strokeDasharray).toBe("");
    expect(frame).not.toHaveBeenCalled();
  });

  it("cancels a queued animation frame when destroyed", () => {
    const root = document.createElement("div");
    const cancelFrame = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 17));
    vi.stubGlobal("cancelAnimationFrame", cancelFrame);
    SVGElement.prototype.getTotalLength = vi.fn(() => 42);
    const ui = mountUI(root, callbacks());

    ui.render(readyState());
    ui.destroy();

    expect(cancelFrame).toHaveBeenCalledWith(17);
  });

  it("stops routing events after destruction", () => {
    const root = document.createElement("div");
    const handlers = callbacks();
    const ui = mountUI(root, handlers);
    ui.render(readyState());

    ui.destroy();
    root.querySelector("[data-character-index]").click();
    root.querySelector('[data-action="next"]').click();

    expect(handlers.onSelect).not.toHaveBeenCalled();
    expect(handlers.onNext).not.toHaveBeenCalled();
  });
});

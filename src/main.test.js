import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { REMOTE_BASE } from "./kanjivg.js";

const DEPLOYMENT_BASE = "https://example.test/visualizer/";
const manifest = JSON.parse(readFileSync("public/joyo.json", "utf8"));
const localSvg = new Map([
  ["04eca.svg", readFileSync("public/kanji/04eca.svg", "utf8")],
  ["056de.svg", readFileSync("public/kanji/056de.svg", "utf8")],
  ["20b9f.svg", readFileSync("public/kanji/20b9f.svg", "utf8")],
]);

function mountAtDeploymentBase() {
  document.head.innerHTML = `<base href="${DEPLOYMENT_BASE}">`;
  document.body.innerHTML = '<main id="app"></main>';
}

function createRealAssetFetch({ offlineFallback = false } = {}) {
  return vi.fn(async (input) => {
    const request = typeof input === "string" ? input : input.url;
    const url = new URL(request, document.baseURI);

    if (url.href === `${DEPLOYMENT_BASE}joyo.json`) {
      return new Response(JSON.stringify(manifest), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.href.startsWith(`${DEPLOYMENT_BASE}kanji/`)) {
      const filename = url.pathname.split("/").at(-1);
      const svg = localSvg.get(filename);
      if (!svg) return new Response("", { status: 404 });
      return new Response(svg, { status: 200, headers: { "Content-Type": "image/svg+xml" } });
    }

    if (url.href === `${REMOTE_BASE}/20bb7.svg`) {
      if (offlineFallback) throw new TypeError("Failed to fetch");
      return new Response(localSvg.get("20b9f.svg").replaceAll("20b9f", "20bb7"), {
        status: 200,
        headers: { "Content-Type": "image/svg+xml" },
      });
    }

    throw new Error(`Request escaped the deployment base: ${url.href}`);
  });
}

function submitPhrase(value) {
  const input = document.querySelector("#phrase");
  input.value = value;
  document.querySelector("form").dispatchEvent(
    new SubmitEvent("submit", { bubbles: true, cancelable: true }),
  );
}

afterEach(() => {
  window.dispatchEvent(new Event("beforeunload"));
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.head.replaceChildren();
  document.body.replaceChildren();
});

it("keeps the interface safe before controller initialization", async () => {
  document.body.innerHTML = '<main id="app"></main>';
  let resolveFetch;
  vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => {
    resolveFetch = resolve;
  })));

  const startup = import("./main.js?startup-race");
  await vi.waitFor(() => expect(document.querySelector("form")).not.toBeNull());

  const form = document.querySelector("form");
  expect(document.querySelector("#phrase").value).toBe("今回");
  form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }));
  document.querySelector('[data-action="previous"]').click();
  document.querySelector('[data-action="play"]').click();
  document.querySelector('[data-action="next"]').click();

  expect(document.querySelector(".validation").textContent).toBe(
    "Visualizer is still loading.",
  );

  resolveFetch({ ok: false });
  await startup;
  expect(document.querySelector(".validation").textContent).toBe(
    "Jōyō manifest could not be loaded.",
  );

  form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }));
  document.querySelector('[data-action="play"]').click();
  expect(document.querySelector(".validation").textContent).toBe(
    "Jōyō manifest could not be loaded.",
  );
});

it("loads and plays the default 今回 from the real manifest and vendored SVGs", async () => {
  vi.useFakeTimers();
  mountAtDeploymentBase();
  const fetchImpl = createRealAssetFetch();
  vi.stubGlobal("fetch", fetchImpl);

  await import("./main.js?real-default-assets");

  expect(document.querySelector("#phrase").value).toBe("今回");
  expect(fetchImpl.mock.calls[0]?.[0]).toBe("./joyo.json");
  expect(document.querySelector(".validation").textContent).toBe("");
  expect([...document.querySelectorAll("[data-character-index]")].map((button) => button.firstChild.data))
    .toEqual(["今", "回"]);
  expect(document.querySelectorAll(".stroke")).toHaveLength(4);
  expect(document.querySelector(".progress").textContent).toContain("phrase stroke 1 of 10");
  expect(fetchImpl.mock.calls.map(([request]) => request)).toEqual(expect.arrayContaining([
    "./joyo.json",
    "./kanji/04eca.svg",
    "./kanji/056de.svg",
  ]));
  expect(fetchImpl.mock.calls.some(([request]) => String(request).startsWith("https://"))).toBe(false);

  document.querySelector('[data-action="play"]').click();
  vi.advanceTimersByTime(12_500);

  expect(document.querySelector(".progress").textContent).toContain("phrase stroke 10 of 10");
  expect(document.querySelector('[data-action="play"]').textContent).toBe("Play");
});

it("loads a non-Jōyō character through the pinned online fallback", async () => {
  mountAtDeploymentBase();
  const fetchImpl = createRealAssetFetch();
  vi.stubGlobal("fetch", fetchImpl);
  await import("./main.js?real-fallback-assets");

  submitPhrase("𠮷");
  await vi.waitFor(() => {
    expect(document.querySelector(".progress").textContent).toContain("online fallback");
  });

  expect(document.querySelector(".progress").textContent).toContain("𠮷 — stroke 1 of 5");
  expect(fetchImpl).toHaveBeenCalledWith(`${REMOTE_BASE}/20bb7.svg`);
});

it("shows the exact offline fallback error through the composed interface", async () => {
  mountAtDeploymentBase();
  vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
  const fetchImpl = createRealAssetFetch({ offlineFallback: true });
  vi.stubGlobal("fetch", fetchImpl);
  await import("./main.js?real-offline-fallback");

  submitPhrase("𠮷");
  await vi.waitFor(() => {
    expect(document.querySelector(".character-error").textContent).toBe(
      "Not bundled and currently offline.",
    );
  });

  expect(document.querySelector("[data-character-index]").disabled).toBe(true);
  expect([...document.querySelectorAll("[data-action]")].every((button) => button.disabled))
    .toBe(true);
});

it("keeps supplementary-plane 𠮟 as one locally loaded phrase position", async () => {
  mountAtDeploymentBase();
  const fetchImpl = createRealAssetFetch();
  vi.stubGlobal("fetch", fetchImpl);
  await import("./main.js?real-supplementary-asset");

  submitPhrase("𠮟");
  await vi.waitFor(() => {
    expect(document.querySelector(".progress").textContent).toContain("𠮟 — stroke 1 of 5");
  });

  expect(document.querySelectorAll("[data-character-index]")).toHaveLength(1);
  expect(document.querySelector("[data-character-index]").firstChild.data).toBe("𠮟");
  expect(fetchImpl).toHaveBeenCalledWith("./kanji/20b9f.svg");
});

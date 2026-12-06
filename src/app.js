import { segmentPhrase } from "./text.js";
import { createPlayerState, isAtPhraseEnd, playerReducer } from "./player.js";

export function createAppController({
  loader,
  onChange,
  schedule = setTimeout,
  cancel = clearTimeout,
  intervalMs = 1250,
}) {
  let state = createPlayerState([]);
  let generation = 0;
  let timer = null;
  let playbackEpoch = 0;

  const emit = () => onChange(state);
  const dispatch = (action) => {
    state = playerReducer(state, action);
    emit();
  };
  const stopTimer = () => {
    playbackEpoch += 1;
    if (timer !== null) cancel(timer);
    timer = null;
  };

  async function submit(text) {
    const specs = segmentPhrase(text);
    if (!specs.length) throw new Error("Enter at least one character.");

    const requestGeneration = ++generation;
    stopTimer();
    dispatch({
      type: "replace-entries",
      entries: specs.map((entry) => ({ ...entry, status: "loading" })),
    });

    const unique = [...new Map(specs.map((entry) => [entry.filename, entry])).values()];
    await Promise.allSettled(unique.map(async (entry) => {
      try {
        const result = await loader.load(entry);
        if (requestGeneration !== generation) return;
        for (const [index, spec] of specs.entries()) {
          if (requestGeneration !== generation) return;
          if (spec.filename === entry.filename) {
            dispatch({ type: "resolve-entry", index, result });
          }
        }
      } catch (error) {
        if (requestGeneration !== generation) return;
        for (const [index, spec] of specs.entries()) {
          if (requestGeneration !== generation) return;
          if (spec.filename === entry.filename) {
            dispatch({ type: "reject-entry", index, error });
          }
        }
      }
    }));
  }

  const pause = () => {
    stopTimer();
    if (state.playing) dispatch({ type: "pause" });
  };
  const move = (type) => {
    pause();
    dispatch({ type });
  };
  const scheduleTick = (expectedEpoch) => {
    if (expectedEpoch !== playbackEpoch || !state.playing || timer !== null) return;
    timer = schedule(() => {
      if (expectedEpoch !== playbackEpoch) return;
      timer = null;
      tick(expectedEpoch);
    }, intervalMs);
  };
  const tick = (expectedEpoch) => {
    if (expectedEpoch !== playbackEpoch || !state.playing) return;
    if (isAtPhraseEnd(state)) {
      dispatch({ type: "pause" });
      return;
    }
    dispatch({ type: "next" });
    scheduleTick(expectedEpoch);
  };
  const togglePlay = () => {
    if (state.playing) return pause();
    const expectedEpoch = playbackEpoch;
    if (isAtPhraseEnd(state)) dispatch({ type: "restart" });
    if (expectedEpoch !== playbackEpoch) return;
    dispatch({ type: "play" });
    scheduleTick(expectedEpoch);
  };

  return {
    submit,
    clear: () => {
      generation += 1;
      stopTimer();
      dispatch({ type: "replace-entries", entries: [] });
    },
    select: (index) => {
      pause();
      dispatch({ type: "select", index });
    },
    previous: () => move("previous"),
    next: () => move("next"),
    togglePlay,
    getState: () => state,
    dispose: () => {
      generation += 1;
      pause();
    },
  };
}

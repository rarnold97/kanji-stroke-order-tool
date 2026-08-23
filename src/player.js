const readyIndices = (entries) => entries
  .map((entry, index) => (
    entry.status === "ready" && entry.data?.strokes.length ? index : -1
  ))
  .filter((index) => index >= 0);

const automaticIndex = (entries) => {
  const index = entries.findIndex((entry) => entry.status !== "error");
  return index >= 0 ? index : 0;
};

export function createPlayerState(entries) {
  return {
    entries,
    characterIndex: automaticIndex(entries),
    strokeIndex: 0,
    playing: false,
    selectionExplicit: false,
  };
}

function replaceEntry(state, index, entry) {
  const entries = state.entries.map((current, currentIndex) => (
    currentIndex === index ? entry : current
  ));
  const indices = readyIndices(entries);
  const retainExplicitSelection = state.selectionExplicit
    && indices.includes(state.characterIndex);
  const characterIndex = retainExplicitSelection
    ? state.characterIndex
    : automaticIndex(entries);

  return {
    ...state,
    entries,
    characterIndex,
    strokeIndex: characterIndex === state.characterIndex ? state.strokeIndex : 0,
    selectionExplicit: retainExplicitSelection,
  };
}

export function playerReducer(state, action) {
  if (action.type === "replace-entries") return createPlayerState(action.entries);
  if (action.type === "resolve-entry") {
    return replaceEntry(state, action.index, {
      ...state.entries[action.index],
      status: "ready",
      ...action.result,
    });
  }
  if (action.type === "reject-entry") {
    return replaceEntry(state, action.index, {
      ...state.entries[action.index],
      status: "error",
      error: action.error,
    });
  }

  const indices = readyIndices(state.entries);
  if (!indices.length) return { ...state, playing: false };

  if (action.type === "select") {
    if (!indices.includes(action.index)) return state;
    return {
      ...state,
      characterIndex: action.index,
      strokeIndex: 0,
      playing: false,
      selectionExplicit: true,
    };
  }
  if (action.type === "pause") return { ...state, playing: false };
  const playbackLocked = state.entries.some((entry) => entry.status === "loading")
    || !indices.includes(state.characterIndex);
  if (
    playbackLocked
    && ["play", "next", "previous"].includes(action.type)
  ) return { ...state, playing: false };
  if (action.type === "play") return { ...state, playing: true };
  if (action.type === "restart") {
    return {
      ...state,
      characterIndex: indices[0],
      strokeIndex: 0,
      playing: false,
      selectionExplicit: false,
    };
  }

  const position = Math.max(0, indices.indexOf(state.characterIndex));
  const count = state.entries[state.characterIndex].data.strokes.length;
  if (action.type === "next") {
    if (state.strokeIndex < count - 1) return { ...state, strokeIndex: state.strokeIndex + 1 };
    return { ...state, characterIndex: indices[(position + 1) % indices.length], strokeIndex: 0 };
  }
  if (action.type === "previous") {
    if (state.strokeIndex > 0) return { ...state, strokeIndex: state.strokeIndex - 1 };
    const characterIndex = indices[(position - 1 + indices.length) % indices.length];
    return {
      ...state,
      characterIndex,
      strokeIndex: state.entries[characterIndex].data.strokes.length - 1,
    };
  }
  return state;
}

export function getPhraseProgress(state) {
  const ready = readyIndices(state.entries);
  const total = ready.reduce(
    (sum, index) => sum + state.entries[index].data.strokes.length,
    0,
  );
  if (!ready.includes(state.characterIndex)) return { current: 0, total };

  const current = ready
    .filter((index) => index < state.characterIndex)
    .reduce((sum, index) => sum + state.entries[index].data.strokes.length, 0)
    + state.strokeIndex + 1;
  return { current, total };
}

export function isAtPhraseEnd(state) {
  const ready = readyIndices(state.entries);
  const last = ready.at(-1);
  return last !== undefined
    && state.characterIndex === last
    && state.strokeIndex === state.entries[last].data.strokes.length - 1;
}

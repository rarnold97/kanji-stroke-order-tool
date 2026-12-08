#!/bin/sh

if ! command -v uv >/dev/null 2>&1; then
    printf '%s\n' 'Error: uv is required. Install it from https://docs.astral.sh/uv/ and try again.' >&2
    exit 1
fi

project_dir=$(CDPATH= cd -P "$(dirname "$0")" && pwd) || exit 1
cd "$project_dir" || exit 1
exec uv run app.py "$@"

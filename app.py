from __future__ import annotations

import argparse
import functools
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class QuietStaticHandler(SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        pass


def resolve_dist(project_root: Path) -> Path:
    dist = project_root / "dist"
    if not (dist / "index.html").is_file():
        raise FileNotFoundError(
            "The bundled production build is missing. Re-download the complete "
            "workspace or run `npm install && npm run build`."
        )
    return dist


def create_server(
    dist: Path, host: str, port: int
) -> ThreadingHTTPServer:
    handler = functools.partial(QuietStaticHandler, directory=str(dist))
    return ThreadingHTTPServer((host, port), handler)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Serve the bundled Kanji Stroke Visualizer."
    )
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument(
        "--port",
        type=int,
        default=0,
        help="Port to use; 0 selects an available port automatically.",
    )
    parser.add_argument(
        "--no-browser",
        dest="open_browser",
        action="store_false",
        default=True,
        help="Do not open the app in the default browser.",
    )
    return parser


def main() -> int:
    arguments = build_parser().parse_args()
    project_root = Path(__file__).resolve().parent
    dist = resolve_dist(project_root)
    server = create_server(dist, arguments.host, arguments.port)
    port = server.server_address[1]
    browser_host = "127.0.0.1" if arguments.host == "0.0.0.0" else arguments.host
    url = f"http://{browser_host}:{port}/"

    print(f"Kanji Stroke Visualizer: {url}")
    print("Press Ctrl-C to stop.")
    if arguments.open_browser:
        threading.Timer(0.15, webbrowser.open, args=(url,)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

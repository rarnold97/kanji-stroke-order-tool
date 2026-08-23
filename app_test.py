from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path
from urllib.request import urlopen

import app


class LauncherTests(unittest.TestCase):
    def test_resolve_dist_requires_bundled_build(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)

            with self.assertRaisesRegex(FileNotFoundError, "bundled production build"):
                app.resolve_dist(root)

            dist = root / "dist"
            dist.mkdir()
            (dist / "index.html").write_text("ready", encoding="utf-8")

            self.assertEqual(app.resolve_dist(root), dist)

    def test_server_serves_the_bundled_build_on_an_available_port(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            dist = Path(directory)
            (dist / "index.html").write_text("<h1>ready</h1>", encoding="utf-8")
            server = app.create_server(dist, "127.0.0.1", 0)
            thread = threading.Thread(target=server.serve_forever)
            thread.start()

            try:
                port = server.server_address[1]
                with urlopen(f"http://127.0.0.1:{port}/", timeout=2) as response:
                    self.assertEqual(response.status, 200)
                    self.assertEqual(response.read(), b"<h1>ready</h1>")
            finally:
                server.shutdown()
                server.server_close()
                thread.join(timeout=2)

    def test_cli_defaults_to_localhost_available_port_and_opens_browser(self) -> None:
        arguments = app.build_parser().parse_args([])

        self.assertEqual(arguments.host, "127.0.0.1")
        self.assertEqual(arguments.port, 0)
        self.assertTrue(arguments.open_browser)

    def test_cli_can_disable_browser_opening(self) -> None:
        arguments = app.build_parser().parse_args(["--no-browser"])

        self.assertFalse(arguments.open_browser)


if __name__ == "__main__":
    unittest.main()

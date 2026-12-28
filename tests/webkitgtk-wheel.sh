#!/bin/sh
# Playwright's wheel injection skips GTK's native Shift handling. Send X11
# notches to a real WebKitGTK view on a private display instead.
set -eu
cd "$(dirname "$0")/.."
npm run build
GDK_BACKEND=x11 GDK_SCALE=1 xvfb-run -a python3 - <<'PY'
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import json
import signal
import subprocess
import time

import gi
gi.require_version("Gtk", "4.0")
gi.require_version("WebKit", "6.0")
from gi.repository import GLib, Gtk, WebKit

signal.alarm(40)
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="dist"))
Thread(target=server.serve_forever, daemon=True).start()

window = Gtk.Window(decorated=False, default_width=1024, default_height=730)
view = WebKit.WebView()
window.set_child(view)
window.present()
view.set_zoom_level(1.25)
view.load_uri(f"http://127.0.0.1:{server.server_port}/")

def evaluate(expression):
    results = []
    view.evaluate_javascript(f"JSON.stringify({expression})", -1, None, None, None,
                             lambda _, task: results.append(task))
    while not results:
        GLib.MainContext.default().iteration(True)
    return json.loads(view.evaluate_javascript_finish(results[0]).to_string())

def wait_for(expression):
    deadline = time.monotonic() + 15
    while not (value := evaluate(expression)):
        if time.monotonic() > deadline:
            raise TimeoutError(expression)
        time.sleep(0.03)
    return value

wait_for('document.readyState === "complete" && !!document.querySelector(".plot")')
evaluate('document.querySelector("details:has(.plot) summary").click() || true')
wait_for('!!document.querySelector(".plot .width") && !document.querySelector(".panel[style*=clip]")')
evaluate('document.querySelector(".plot").scrollIntoView({block:"center",behavior:"instant"}) || true')
assert evaluate("innerHeight") == 584

for selector in [".width", ".split"]:
    x, y, before = evaluate(f"""(() => {{
        const plot = document.querySelector('.plot')
        const control = plot.querySelector('{selector}')
        const rect = control.getBoundingClientRect()
        window.moved = window.notch = null
        plot.addEventListener('pointermove', () => window.moved = true, {{ once: true }})
        plot.addEventListener('wheel', e => {{
            window.notch = [e.isTrusted, e.shiftKey, e.deltaX, e.deltaY, +control.getAttribute('aria-valuenow')]
        }}, {{ once: true }})
        return [rect.x + rect.width / 2, plot.getBoundingClientRect().y + 35, +control.getAttribute('aria-valuenow')]
    }})()""")
    zoom = view.get_zoom_level()
    subprocess.run(["xdotool", "mousemove", str(round(x * zoom)), str(round(y * zoom))], check=True)
    wait_for("window.moved")
    subprocess.run(["xdotool", "keydown", "Shift_L", "click", "4", "keyup", "Shift_L"], check=True)
    trusted, shift, dx, dy, after = wait_for("window.notch")
    assert trusted and shift and dx == -81 and dy == 0, (trusted, shift, dx, dy)
    assert after > before, (selector, before, after)
    print(f"125% Shift+wheel up on {selector} increased {before} to {after}")
PY

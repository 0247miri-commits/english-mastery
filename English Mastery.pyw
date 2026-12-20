# English Mastery launcher
# Serves the app from http://localhost:8765 (instead of file://) and opens it in an app window.
# If an older copy of the app (from another folder) is already running, it is stopped first,
# so the window always shows the files from THIS folder.
import functools
import http.server
import os
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser

PORT = 8765
HERE = os.path.dirname(os.path.abspath(__file__))
URL = f"http://localhost:{PORT}/index.html"
httpd = None


def port_in_use():
    s = socket.socket()
    s.settimeout(0.5)
    try:
        s.connect(("127.0.0.1", PORT))
        return True
    except OSError:
        return False
    finally:
        s.close()


def ask_running(path):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}{path}", timeout=2) as r:
            return r.read().decode("utf-8")
    except Exception:
        return None


def message(text):
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(0, text, "English Mastery", 0x40)
    except Exception:
        pass


def open_app():
    candidates = [
        r"%ProgramFiles%\Google\Chrome\Application\chrome.exe",
        r"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe",
        r"%LocalAppData%\Google\Chrome\Application\chrome.exe",
        r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe",
        r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe",
    ]
    for c in candidates:
        path = os.path.expandvars(c)
        if os.path.isfile(path):
            subprocess.Popen([path, f"--app={URL}"])
            return
    webbrowser.open(URL)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):  # pythonw has no console
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _text(self, text):
        data = text.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/__em_folder":
            return self._text(HERE)
        if self.path == "/__em_shutdown":
            self._text("bye")
            threading.Thread(target=httpd.shutdown, daemon=True).start()
            return
        return super().do_GET()


if __name__ == "__main__":
    if port_in_use():
        folder = ask_running("/__em_folder")
        if folder and os.path.normcase(folder) == os.path.normcase(HERE):
            open_app()  # this folder is already running
            sys.exit(0)
        ask_running("/__em_shutdown")  # stop the copy from another folder
        for _ in range(30):
            if not port_in_use():
                break
            time.sleep(0.1)
        if port_in_use():
            message("גרסה ישנה של האפליקציה עדיין פועלת ברקע.\n"
                    "סגרו אותה במנהל המשימות (התהליך pythonw.exe) או הפעילו מחדש את המחשב, "
                    "ואז פתחו שוב את English Mastery.")
            sys.exit(1)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Handler, directory=HERE))
    threading.Timer(0.6, open_app).start()
    httpd.serve_forever()

#!/usr/bin/env python3
# ---
# name: ui-shots
# description: Screenshot the web page: sample data light, dark at 390px, and empty
# usage: ui-shots.py [--out <dir>] [--browser firefox]
# ---
import argparse, os, pathlib, re, shutil, signal, subprocess, sys, tempfile, time

# step[input]: Read arguments | output folder and browser
parser = argparse.ArgumentParser(description="Screenshot the Scriptsmith web page")
parser.add_argument("--out", help="folder for the pictures (default: a new temporary one)")
parser.add_argument("--browser", default="firefox")
args = parser.parse_args()
# stop: playwright-cli is not installed
if not shutil.which("playwright-cli"):
    sys.exit("playwright-cli is not on PATH")
root = pathlib.Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip())
out = pathlib.Path(args.out or tempfile.mkdtemp(prefix="ui-shots-")).resolve()
out.mkdir(parents=True, exist_ok=True)
servers = []


def serve(command, cwd, env=None):
    """Starts a server and returns the link it prints."""
    log = tempfile.TemporaryFile(mode="w+")
    server = subprocess.Popen(command, cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
    servers.append(server)
    for _ in range(300):
        log.seek(0)
        output = log.read()
        link = re.search(r"http://127\.0\.0\.1:\d+/\?token=[\w-]+", output)
        if link:
            return link.group()
        if server.poll() is not None:
            break
        time.sleep(0.2)
    sys.exit(f"no link from {command}:\n{output}")


def browser(*command):
    subprocess.run(["playwright-cli", "-s=ui-shots", *command], cwd=out, check=True, stdout=subprocess.DEVNULL)


try:
    # step[process]: Start both pages | sample data, and an empty home
    sample = serve(["bun", "dev.ts"], root)
    empty_dir = tempfile.mkdtemp(prefix="ui-shots-empty-")
    empty = serve([str(root / "bin" / "scriptsmith"), "ui"], empty_dir, {**os.environ, "HOME": empty_dir})

    # step[process]: Take pictures | light, dark and narrow, empty
    browser("open", f"--browser={args.browser}", sample)
    browser("resize", "1280", "1100")
    time.sleep(1)
    browser("screenshot", "--filename=light.png", "--full-page")
    browser("click", "text=Dark theme")
    browser("resize", "390", "1300")
    time.sleep(1)
    browser("screenshot", "--filename=dark-390.png", "--full-page")
    browser("resize", "1280", "700")
    browser("goto", empty)
    time.sleep(1)
    browser("screenshot", "--filename=empty.png")
finally:
    # step[process]: Clean up | close the browser and stop both servers
    subprocess.run(["playwright-cli", "-s=ui-shots", "close"], cwd=out, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for server in servers:
        if server.poll() is None:
            os.killpg(server.pid, signal.SIGTERM)

# step[output]: List the pictures | full paths
for name in ("light.png", "dark-390.png", "empty.png"):
    print(out / name)

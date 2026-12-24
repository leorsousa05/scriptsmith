# Changelog

## 0.3.0

- Unrelated inline scripts (`python3 -c`, heredocs) no longer count as the same task.
- A run of three commands repeated across separate calls are detected.
- A repeat is pointed out again at the tenth run.
- At session start the script list shows usage, puts the most used first and flags failing scripts.
- The last error line of a failed script is shown on the web page.
- CI runs on macOS as well as Linux.
- The skill gives Claude the full path to `scriptsmith` when it is not on `PATH`.

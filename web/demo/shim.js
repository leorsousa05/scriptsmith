// Answers the page's requests from DEMO, so it runs as static files. Dates are counted back from today.
for (const script of DEMO.scripts) {
  script.days = {};
  for (let i = 0, left = script.count - 1; left > 0 && i < 30; i++) {
    const count = Math.min(left, (i * script.rhythm) % 4);
    if (count) script.days[new Date(Date.now() - i * 86400000).toLocaleDateString("sv")] = count;
    left -= count;
  }
  script.lastRun = new Date(Date.now() - script.rhythm * 3600000).toISOString();
}
const realFetch = window.fetch;
window.fetch = async (path, options = {}) => {
  if (!String(path).startsWith("/api/")) return realFetch(path, options);
  const answer = (body, status = 200) => new Response(JSON.stringify(body), { status });
  if (options.method && options.method !== "GET") return answer({ error: "This is a demo: nothing can be changed." }, 405);
  const name = path.slice("/api/".length);
  const found = name.startsWith("scripts/") ? DEMO.details[name.slice("scripts/".length)] : DEMO[name];
  return found ? answer(found) : answer({ error: "not found" }, 404);
};

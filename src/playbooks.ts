import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isHomeProject, projectRoot } from "./paths";

const KINDS = ["script", "judge", "stop"] as const;
const MARK = "<!-- scriptsmith: playbook -->";
const STEP = /^## step\[(\w+)\]:([^]*)$/;
const MAX_BYTES = 100_000;

export type PlaybookStep = { kind: (typeof KINDS)[number]; title: string; note: string };
export type Playbook = { name: string; description: string; steps: PlaybookStep[] };

const stat = (path: string) => lstatSync(path, { throwIfNoEntry: false });

function parse(name: string, text: string): Playbook {
  const header = /^---\r?\n([\s\S]*?)^---\r?$/m.exec(text)?.[1] ?? "";
  // Fenced blocks hold examples, which are not steps.
  const steps = text.replace(/^```[\s\S]*?^```/gm, "").split(/\r?\n/).flatMap((line): PlaybookStep[] => {
    const found = STEP.exec(line);
    if (!found) return [];
    const [title, ...note] = found[2].split("|");
    // An unknown kind is shown as judgment, the careful reading of it.
    return [{ kind: KINDS.find((kind) => kind === found[1]) ?? "judge", title: title.trim(), note: note.join("|").trim() }];
  });
  return { name, description: /^description:(.*)$/m.exec(header)?.[1].trim().slice(0, 200) ?? "", steps };
}

/** The project's skills that Scriptsmith wrote as playbooks. */
export function listPlaybooks(cwd: string): Playbook[] {
  const claude = join(projectRoot(cwd), ".claude");
  const dir = join(claude, "skills");
  // A cloned repo could point these anywhere; the user's own ~/.claude may be a dotfiles link.
  const linked = !isHomeProject(cwd) && [claude, dir].some((path) => stat(path)?.isSymbolicLink());
  if (linked || !stat(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const file = join(dir, entry.name, "SKILL.md");
      try {
        const found = stat(file);
        if (!found?.isFile() || found.size > MAX_BYTES) return [];
        const text = readFileSync(file, "utf8");
        return text.includes(MARK) ? parse(entry.name, text) : [];
      } catch {
        return []; // one unreadable skill must not hide the rest
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

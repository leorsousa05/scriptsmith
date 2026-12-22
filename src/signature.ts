const TRIVIAL = new Set("ls cd pwd cat echo head tail grep rg find wc which sleep mkdir scriptsmith sed for done fi".split(" "));
const TRIVIAL_GIT = new Set("status diff log add commit push".split(" "));
const INTERPRETER = /(^|\/)(python3?|node|bun|bash|sh|ruby|perl)$/;
const HEREDOC = /<<-?[ \t]*\\?(['"]?)([\w-]+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g;

type Word = { text: string; quoted: boolean };

// shortcut: not a shell parser ($(...) and loops are read as plain words); Claude judges the nudge anyway.
function steps(command: string): Word[][] {
  const source = command.replace(HEREDOC, " <inline>$3").replace(/\\\n/g, " ");
  const all: Word[][] = [[]];
  const token = /(&&|\|\||[;\n]|(?<![>&])\|)|#[^\n]*|((?:'[^']*'|"(?:\\.|[^"\\])*"|\\.|&(?!&)|[^\s;|&'"])+)/g;
  for (const [, separator, word] of source.matchAll(token)) {
    if (separator) all.push([]);
    else if (word) all[all.length - 1].push({ text: word, quoted: /['"]/.test(word) });
  }
  return all;
}

const PREFIX = new Set("rtk time env nice nohup do then else".split(" "));

/** Drops variable assignments and wrappers, so `timeout 60 rtk ls` reads as `ls`. */
function core(words: Word[]): Word[] {
  let i = 0;
  while (i < words.length) {
    const { text } = words[i];
    if (/^\w+=/.test(text) || PREFIX.has(text)) i++;
    else if (text === "uv" && words[i + 1]?.text === "run") i += 2;
    else if (text === "timeout") {
      i++;
      while (words[i]?.text.startsWith("-")) i++;
      i++;
    } else break;
  }
  return words.slice(i);
}

/** Each step's words with quotes, assignments and wrappers removed. */
export const commandWords = (command: string): string[][] =>
  steps(command).map((words) => core(words).map((w) => w.text.replace(/['"]/g, "")));

function withoutRedirects(words: Word[]): Word[] {
  const kept: Word[] = [];
  for (let i = 0; i < words.length; i++) {
    const { text, quoted } = words[i];
    const redirect = !quoted && text !== "<inline>" && /^(\d*|&)[<>]/.test(text);
    if (!redirect) kept.push(words[i]);
    else if (/[<>]$/.test(text)) i++;
  }
  return kept;
}

const GIT_VALUE_OPTIONS = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace"]);

/** `git -C dir status` reads as `git status`. */
function withoutGitOptions(args: Word[]): Word[] {
  let i = 0;
  while (args[i]?.text.startsWith("-")) i += GIT_VALUE_OPTIONS.has(args[i].text) ? 2 : 1;
  return args.slice(i);
}

function normalize(words: Word[]) {
  const [program, ...given] = withoutRedirects(core(words));
  if (!program) return null;
  const rest = program.text === "git" ? withoutGitOptions(given) : given;
  const sub = rest[0] && !rest[0].quoted && /^[a-z][a-z-]*$/.test(rest[0].text) ? rest[0].text : "";
  if (TRIVIAL.has(program.text) || (program.text === "git" && TRIVIAL_GIT.has(sub))) return null;

  const args = rest.slice(sub ? 1 : 0);
  const inline = args.some(
    (w) => w.text === "<inline>" || (INTERPRETER.test(program.text) && /^-[ce]$/.test(w.text)),
  );
  const shape = args.map((w) => (w.text === "<inline>" ? w.text : w.text.startsWith("-") ? w.text.split("=")[0] : "_"));
  return { text: [program.text, sub, ...shape].filter(Boolean).join(" "), inline, args: args.length };
}

/** Shape of a command with its values removed, or null when it is not worth counting. */
export function signature(command: string): string | null {
  const found = steps(command).map(normalize).filter((step) => step !== null);
  const worthIt = found.length >= 2 || found.some((step) => step.inline || step.args >= 3);
  return worthIt ? found.map((step) => step.text).join(" ; ") : null;
}

import { memo, useEffect, useRef } from "react";

// Comment, string, keyword, number. The alternatives do not overlap, so long lines stay fast.
const SYNTAX = /((?<=^|\s)#.*)|("(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?)|\b(and|case|class|def|do|done|echo|elif|else|esac|except|exit|False|fi|for|from|function|if|import|in|lambda|local|None|not|or|raise|return|set|then|True|try|while|with)\b|\b(\d+)\b/g;
const TOKENS = ["text-mute italic", "text-[var(--bronze)]", "text-[var(--purple)] font-medium", "text-[var(--blue)]"];

function highlight(text: string) {
  if (text.length > 2000) return text;
  const parts: React.ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(SYNTAX)) {
    const kind = match.slice(1).findIndex(Boolean);
    parts.push(text.slice(end, match.index), <span key={match.index} className={TOKENS[kind]}>{match[0]}</span>);
    end = match.index + match[0].length;
  }
  parts.push(text.slice(end));
  return parts;
}

const Line = memo(({ number, text, hit }: { number: number; text: string; hit: boolean }) => (
  <div data-hit={hit || undefined} className="w-max min-w-full px-3 whitespace-pre data-hit:bg-(--c)/15 data-hit:shadow-[inset_3px_0_var(--c)]">
    <span className="mr-3 inline-block w-8 text-right text-mute select-none">{number}</span>
    {highlight(text)}
  </div>
));

export function CodeView({ code, from, to, kind }: { code: string; from: number; to: number; kind: string }) {
  const box = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const first = box.current?.querySelector<HTMLElement>("[data-hit]");
    if (box.current) box.current.scrollTop = first ? first.offsetTop - 30 : 0;
  }, [code, from, to]);

  return (
    <pre ref={box} tabIndex={0} aria-label="Script code" className={`k-${kind} relative min-h-0 flex-1 overflow-auto rounded-b-lg bg-sunken py-2 font-mono text-xs leading-6`}>
      {code.replace(/\r?\n$/, "").split(/\r?\n/).map((text, index) => (
        <Line key={index} number={index + 1} text={text} hit={index + 1 >= from && index + 1 <= to} />
      ))}
    </pre>
  );
}

// Known token shapes, plus a literal value given to a secret-sounding name. Repeats are bounded to stay fast.
const SECRET = [
  /-----BEGIN [A-Z ]{0,20}PRIVATE KEY-----/,
  /\b(sk-[\w-]{20}|gh[pousr]_\w{30}|glpat-[\w-]{20}|[sr]k_(live|test)_\w{20}|whsec_\w{20}|npm_\w{30}|AIza[\w-]{30}|github_pat_\w{30}|A[KS]IA[0-9A-Z]{16}|xox[abps]-[\w-]{10})/,
  /(token|password|passwd|secret|pwd|passphrase|api[-_]?key|access[-_]?key)\w{0,20}["']?\s{0,8}[=:]\s{0,8}["'][^"'$\s{}<]{8}/i,
  /\bBearer [A-Za-z0-9._-]{16}/,
  /authorization["']?\s{0,3}[:=]\s{0,3}["']?bearer [A-Za-z0-9._-]{16}/i,
  /authorization["']?\s{0,3}[:=]\s{0,3}["']?basic (?!authentication\b)[A-Za-z0-9+\/=]{8}/i,
  /\beyJ[\w-]{10,500}\.[\w-]{10,2000}\.[\w-]{10}/, // JSON Web Token
  /:\/\/[^\s\/:@"'$<{]{0,64}:[^\s\/@"'$<{]+@/, // password inside a URL
];

// Shell needs no quotes around a value; paths and $ references are left alone.
const SHELL_SECRET = /^\s*(?:(?:export|local|readonly)\s+)?\w{0,30}(token|password|passwd|secret|pwd|passphrase|api[-_]?key|access[-_]?key)\w{0,20}=[^"'$\s(`<{\/~.][^$\s`]{7}/i;

// Command output also names values mid-line without quotes, or after a space if they hold a digit; code does that too often to flag it there.
const OUTPUT_SECRET = /(token|password|passwd|secret|pwd|passphrase|api[-_]?key|access[-_]?key)\w{0,20}["']?(\s{0,3}[=:]\s{0,3}|\s{1,3}(?=[^\s"']{0,40}\d))[^\s"']{8}/i;

export const outputHasSecret = (line: string): boolean => OUTPUT_SECRET.test(line) || findSecrets(line, true).length > 0;

/** 1-based numbers of the lines that look like they hold a secret. */
export const findSecrets = (code: string, shell: boolean): number[] => {
  const patterns = shell ? [...SECRET, SHELL_SECRET] : SECRET;
  return code.split("\n").flatMap((line, i) => (patterns.some((pattern) => pattern.test(line)) ? [i + 1] : []));
};

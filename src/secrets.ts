// Known token shapes, plus a literal value given to a secret-sounding name. Repeats are bounded to stay fast.
const SECRET = [
  /-----BEGIN [A-Z ]{0,20}PRIVATE KEY-----/,
  /\b(sk-[\w-]{20}|ghp_\w{30}|github_pat_\w{30}|AKIA[0-9A-Z]{16}|xox[bp]-[\w-]{10})/,
  /(token|password|passwd|secret|api_?key)\w{0,20}["']?\s{0,8}[=:]\s{0,8}["'][^"'$\s{}<]{8}/i,
  /\bBearer [A-Za-z0-9._-]{16}/,
];

/** 1-based numbers of the lines that look like they hold a secret. */
export const findSecrets = (code: string): number[] =>
  code.split("\n").flatMap((line, i) => (SECRET.some((pattern) => pattern.test(line)) ? [i + 1] : []));

// The search box's calculator: a small recursive-descent parser over numbers, + - * / ^ %,
// brackets, a few functions and constants. No eval, no Function, no property access, so nothing
// typed can run as code (expr-eval, the usual library for this, had a code-execution CVE in 2025).
// Pure and unit-tested (src/__tests__/omniAnswers.test.ts).

type Tok = { t: "num"; v: number } | { t: "op"; v: string } | { t: "id"; v: string };

const FUNCS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  log2: Math.log2,
  // Degrees, as people type them into a search box ("sin 30" is 0.5).
  sin: (x) => Math.sin((x * Math.PI) / 180),
  cos: (x) => Math.cos((x * Math.PI) / 180),
  tan: (x) => Math.tan((x * Math.PI) / 180),
  asin: (x) => (Math.asin(x) * 180) / Math.PI,
  acos: (x) => (Math.acos(x) * 180) / Math.PI,
  atan: (x) => (Math.atan(x) * 180) / Math.PI,
};
const CONSTS: Record<string, number> = { pi: Math.PI, "π": Math.PI, e: Math.E, tau: Math.PI * 2 };

function tokenize(src: string): Tok[] | null {
  const out: Tok[] = [];
  let i = 0;
  const s = src.replace(/[×✕]/g, "*").replace(/[÷]/g, "/").replace(/[−–]/g, "-").replace(/\*\*/g, "^");
  while (i < s.length) {
    const c = s[i];
    if (c === " ") { i++; continue; }
    // 1,234.5 (commas only as thousands separators), .5, 2e3
    const num = /^(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?([eE][+-]?\d+)?/.exec(s.slice(i));
    if (num && num[0] && /[\d.]/.test(c) && /\d/.test(num[0])) {
      out.push({ t: "num", v: Number(num[0].replace(/,/g, "")) });
      i += num[0].length;
      continue;
    }
    if ("+-*/^%()!".includes(c)) { out.push({ t: "op", v: c }); i++; continue; }
    const id = /^(π|[a-z]+\d?)/i.exec(s.slice(i));
    if (id) {
      const w = id[0].toLowerCase();
      if (w === "x") out.push({ t: "op", v: "*" });
      else if (w === "mod") out.push({ t: "op", v: "mod" });
      else if (w === "of") out.push({ t: "op", v: "of" });
      else if (w in FUNCS || w in CONSTS) out.push({ t: "id", v: w });
      else return null;
      i += id[0].length;
      continue;
    }
    return null;
  }
  return out;
}

const fact = (n: number) => {
  if (n < 0 || !Number.isInteger(n) || n > 170) return NaN;
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
};

/** The value of a maths expression, or null when it isn't one. */
export function evaluate(src: string): number | null {
  const parsed = tokenize(src);
  if (!parsed || !parsed.length) return null;
  const toks: Tok[] = parsed;
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === "op" && peek()!.v === v;
  const startsPrimary = () => {
    const k = peek();
    return !!k && (k.t === "num" || k.t === "id" || (k.t === "op" && k.v === "("));
  };

  function primary(): number {
    const k = toks[p++];
    if (!k) throw 0;
    if (k.t === "num") return k.v;
    if (k.t === "id") {
      if (k.v in CONSTS) return CONSTS[k.v];
      // "sqrt(16)", "sqrt 16"
      return FUNCS[k.v](postfix());
    }
    if (k.v === "(") {
      const v = add();
      if (!isOp(")")) throw 0;
      p++;
      return v;
    }
    throw 0;
  }
  function postfix(): number {
    let v = primary();
    for (;;) {
      if (isOp("!")) { p++; v = fact(v); }
      else if (isOp("%")) { p++; v = v / 100; }
      else return v;
    }
  }
  function pow(): number {
    const b = postfix();
    if (isOp("^")) { p++; return b ** unary(); }
    return b;
  }
  function unary(): number {
    if (isOp("-")) { p++; return -unary(); }
    if (isOp("+")) { p++; return unary(); }
    return pow();
  }
  function mul(): number {
    let v = unary();
    for (;;) {
      if (isOp("*") || isOp("of")) { p++; v *= unary(); }
      else if (isOp("/")) { p++; v /= unary(); }
      else if (isOp("mod")) { p++; const d = unary(); v = ((v % d) + d) % d; }
      // 2(3+4), 2pi
      else if (startsPrimary()) v *= unary();
      else return v;
    }
  }
  function add(): number {
    let v = mul();
    for (;;) {
      if (isOp("+")) {
        p++;
        // "200 + 10%" is 220, as on a pocket calculator.
        const before = p;
        const r = mul();
        v += toks[p - 1]?.t === "op" && toks[p - 1].v === "%" && p - before === 2 ? v * r : r;
      } else if (isOp("-")) {
        p++;
        const before = p;
        const r = mul();
        v -= toks[p - 1]?.t === "op" && toks[p - 1].v === "%" && p - before === 2 ? v * r : r;
      } else return v;
    }
  }
  try {
    const v = add();
    if (p !== toks.length || !Number.isFinite(v)) return null;
    return v;
  } catch {
    // Not maths ("best pizza near me"): the search box shows no answer.
    return null;
  }
}

/**
 * The calculator's answer for what was typed, or null. Plain numbers, dates, phone numbers and
 * version numbers aren't sums, so they get no answer.
 */
export function calcAnswer(input: string): { value: number; text: string; expr: string } | null {
  const q = input.trim().replace(/^=\s*/, "").replace(/\s*=$/, "").replace(/^(what is|what's|calculate|calc)\s+/i, "");
  if (q.length < 2) return null;
  // Needs an operator or a function to be a sum.
  if (!/[+\-*/^%×÷!]|\b(sqrt|cbrt|abs|round|floor|ceil|exp|ln|log2?|sin|cos|tan|asin|acos|atan|mod|of)\b|\d\s*x\s*\d/i.test(q)) return null;
  // 2026-12-05, 555-1234, 1/2/2026
  if (/^\d+(-\d+)+$/.test(q) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(q)) return null;
  // "-5" alone is just a number.
  if (/^[-+]?\d+(\.\d+)?$/.test(q)) return null;
  const v = evaluate(q);
  if (v === null) return null;
  return { value: v, text: formatNumber(v), expr: q };
}

/** A result as people write it: up to 12 significant digits, no float noise ("0.1+0.2" is 0.3). */
export function formatNumber(v: number): string {
  if (Object.is(v, -0)) v = 0;
  const abs = Math.abs(v);
  if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) return v.toExponential(6).replace(/\.?0+e/, "e");
  return String(Number(v.toPrecision(12)));
}

/** "1234567.5" → "1,234,567.5" for display (the copy keeps the plain form). */
export function groupDigits(text: string): string {
  if (/e/i.test(text)) return text;
  const [i, f] = text.split(".");
  const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return f ? `${g}.${f}` : g;
}

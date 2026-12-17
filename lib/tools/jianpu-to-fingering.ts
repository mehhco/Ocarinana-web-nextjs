/**
 * 数字简谱 → 逐音指法的纯解析逻辑。
 *
 * 输入只负责识别音高、升降号和高低音点；节奏、小节线、休止符不参与指法计算。
 * 真正把音级映射成指法图时，再由页面根据孔数和调号去查 FINGERING_MAP。
 */

export const JIANPU_MAX_NOTES = 200;

export type JianpuRegister = "low" | "basic" | "high";

export type JianpuNoteValue =
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "#6"
  | "b7";

export interface ParsedJianpuNote {
  value: JianpuNoteValue;
  hasHighDot: boolean;
  hasLowDot: boolean;
  register: JianpuRegister;
  /** 用于 JianpuNote 展示，例如 1、♭7、♯6 */
  degree: string;
  /** 唱名，例如 高音 do、降 si */
  solfege: string;
  /** 无障碍 / 错误提示用的文字标签，例如 高音1 */
  label: string;
}

export interface JianpuParseResult {
  notes: ParsedJianpuNote[];
  invalidTokens: string[];
  restCount: number;
  truncated: boolean;
}

const SOLFEGE: Record<string, string> = {
  "1": "do",
  "2": "re",
  "3": "mi",
  "4": "fa",
  "5": "sol",
  "6": "la",
  "7": "si",
  "#6": "升 la",
  b7: "降 si",
};

interface TokenParseResult {
  notes: ParsedJianpuNote[];
  restCount: number;
}

function getSolfege(value: string, register: JianpuRegister): string {
  const solfege = SOLFEGE[value] ?? value;

  if (register === "high") return `高音 ${solfege}`;
  if (register === "low") return `低音 ${solfege}`;

  return solfege;
}

/**
 * 允许用户直接粘贴带调号/拍号/速度的简谱文本：
 * 这些头部信息会被当作噪声移除，只保留音符。
 */
function normalizeJianpuSource(source: string): string {
  return (
    source
      // 中文逗号在指法语法里经常当分隔符；英文逗号保留给低音点。
      .replace(/[，、；;]/g, " ")
      .replace(/[｜|]/g, " ")
      .replace(/[（()）[\]{}]/g, " ")
      .replace(/[’‘′]/g, "'")
      .replace(/[\u0307\u02d9]/g, "'")
      .replace(/[\u0323\u0324]/g, ",")
      .replace(/＃/g, "#")
      .replace(/♯/g, "#")
      .replace(/♭/g, "b")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[—–\-_]/g, " ")
      .replace(/[.·]/g, " ")
      .replace(/\b1\s*=\s*[cfg]\b/g, " ")
      .replace(/\b[2346]\s*\/\s*[48]\b/g, " ")
      .replace(/[♩♪]\s*=\s*\d+/g, " ")
      .replace(/(?:速度|tempo|bpm)\s*[:：=]?\s*\d+/g, " ")
  );
}

function parseJianpuToken(token: string): TokenParseResult | null {
  const notes: ParsedJianpuNote[] = [];
  let restCount = 0;
  let index = 0;

  while (index < token.length) {
    const current = token[index];

    if (current === "0") {
      while (token[index] === "0") {
        restCount += 1;
        index += 1;
      }
      continue;
    }

    let accidental = "";

    if (current === "#" || current === "b") {
      accidental = current;
      index += 1;

      if (index >= token.length) return null;
    }

    const digit = token[index];

    if (!/^[1-7]$/.test(digit ?? "")) return null;

    index += 1;

    let highCount = 0;
    let lowCount = 0;

    while (index < token.length && (token[index] === "'" || token[index] === ",")) {
      if (token[index] === "'") highCount += 1;
      else lowCount += 1;
      index += 1;
    }

    if (highCount > 1 || lowCount > 1) return null;
    if (highCount > 0 && lowCount > 0) return null;

    let value: JianpuNoteValue;

    if (accidental === "#") {
      if (digit !== "6") return null;
      value = "#6";
    } else if (accidental === "b") {
      if (digit !== "7") return null;
      value = "b7";
    } else {
      value = digit as JianpuNoteValue;
    }

    const register: JianpuRegister =
      highCount === 1 ? "high" : lowCount === 1 ? "low" : "basic";
    const degree = value === "b7" ? "♭7" : value === "#6" ? "♯6" : value;
    const registerPrefix =
      register === "high" ? "高音" : register === "low" ? "低音" : "";

    notes.push({
      value,
      hasHighDot: register === "high",
      hasLowDot: register === "low",
      register,
      degree,
      solfege: getSolfege(value, register),
      label: `${registerPrefix}${degree}`,
    });
  }

  return { notes, restCount };
}

export function parseJianpuInput(source: string): JianpuParseResult {
  const notes: ParsedJianpuNote[] = [];
  const invalidTokens: string[] = [];
  let restCount = 0;
  let truncated = false;
  const tokens = normalizeJianpuSource(source).split(/\s+/).filter(Boolean);

  for (const token of tokens) {
    const parsed = parseJianpuToken(token);

    if (!parsed) {
      invalidTokens.push(token);
      continue;
    }

    restCount += parsed.restCount;

    for (const note of parsed.notes) {
      if (notes.length >= JIANPU_MAX_NOTES) {
        truncated = true;
        break;
      }

      notes.push(note);
    }

    if (truncated) break;
  }

  return {
    notes,
    invalidTokens,
    restCount,
    truncated,
  };
}

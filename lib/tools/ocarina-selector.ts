export type SelectorQuestionId = "repertoire" | "range" | "experience";

export type SelectorInstrumentType = "6-hole" | "12-hole";

export interface SelectorOption {
  value: string;
  label: string;
  description: string;
}

export interface SelectorQuestion {
  id: SelectorQuestionId;
  question: string;
  helper: string;
  options: readonly SelectorOption[];
}

export type SelectorAnswers = Partial<Record<SelectorQuestionId, string>>;

export interface SelectorRecommendation {
  instrumentType: SelectorInstrumentType;
  instrumentLabel: "六孔" | "十二孔";
  title: string;
  summary: string;
  reasons: string[];
  keyAdvice: string;
  caveat: string;
}

export const SELECTOR_QUESTIONS: readonly SelectorQuestion[] = [
  {
    id: "repertoire",
    question: "你最想用陶笛吹什么？",
    helper: "先想想你最近反复在听的歌。",
    options: [
      {
        value: "kids",
        label: "儿歌、课堂入门曲",
        description: "先把简单旋律吹稳，音域够用就好。",
      },
      {
        value: "stage",
        label: "流行歌、影视 / 游戏配乐",
        description: "旋律跨度更大，往往需要更宽的音域。",
      },
      {
        value: "unsure",
        label: "都想试，还没想好",
        description: "希望以后能吹的曲子尽量多一点。",
      },
    ],
  },
  {
    id: "range",
    question: "你对音域的要求是？",
    helper: "音域就是陶笛能吹出的最低音到最高音。",
    options: [
      {
        value: "basic",
        label: "够吹常见儿歌就行",
        description: "不追求低音，先把中高音区吹好。",
      },
      {
        value: "wide",
        label: "希望低音更完整、曲目更广",
        description: "以后可能会吹一些有低音的流行曲。",
      },
      {
        value: "unsure",
        label: "不确定",
        description: "还没比较过六孔和十二孔。",
      },
    ],
  },
  {
    id: "experience",
    question: "你打算怎么开始学？",
    helper: "没有标准答案，按你真实的情况选。",
    options: [
      {
        value: "low-cost",
        label: "完全零基础，先低成本试试",
        description: "先买一支好上手的，确认自己会持续练。",
      },
      {
        value: "long-term",
        label: "准备长期学，或有老师带",
        description: "愿意一步到位，直接买音域更宽的。",
      },
      {
        value: "portable",
        label: "给孩子 / 长辈买，轻便好按更重要",
        description: "孔位越少、越容易按，越愿意拿起来吹。",
      },
    ],
  },
];

function getOption(
  questionId: SelectorQuestionId,
  value: string
): SelectorOption | null {
  const question = SELECTOR_QUESTIONS.find((item) => item.id === questionId);
  return question?.options.find((option) => option.value === value) ?? null;
}

export function isSelectorComplete(
  answers: SelectorAnswers
): answers is Record<SelectorQuestionId, string> {
  return SELECTOR_QUESTIONS.every(
    (question) => typeof answers[question.id] === "string"
  );
}

/**
 * 3 个问题的决策规则：
 * - 想吹流行/影视游戏，或明确要更宽音域 → 十二孔；
 * - 准备长期学 / 有老师带 → 十二孔；
 * - 儿歌入门、预算优先、便携优先 → 六孔；
 * - 其它“还不确定”的情况默认十二孔，避免很快遇到音域不够。
 */
export function getSelectorRecommendation(
  answers: SelectorAnswers
): SelectorRecommendation | null {
  if (!isSelectorComplete(answers)) return null;

  const repertoire = getOption("repertoire", answers.repertoire);
  const range = getOption("range", answers.range);
  const experience = getOption("experience", answers.experience);

  if (!repertoire || !range || !experience) return null;

  let instrumentType: SelectorInstrumentType;

  if (
    answers.repertoire === "stage" ||
    answers.range === "wide" ||
    answers.experience === "long-term"
  ) {
    instrumentType = "12-hole";
  } else if (
    answers.repertoire === "kids" ||
    answers.experience === "low-cost" ||
    answers.experience === "portable"
  ) {
    instrumentType = "6-hole";
  } else {
    instrumentType = "12-hole";
  }

  const isTwelveHole = instrumentType === "12-hole";
  const reasons: string[] = [];

  if (isTwelveHole) {
    if (answers.repertoire === "stage") {
      reasons.push(
        "你想吹流行歌、影视或游戏配乐，这类曲子的音域跨度通常更大。"
      );
    }
    if (answers.range === "wide") {
      reasons.push(
        "你希望低音更完整；在 1=C 时，十二孔比六孔多一个低音 6。"
      );
    }
    if (answers.experience === "long-term") {
      reasons.push(
        "你准备长期学或有老师带，直接选十二孔可以少一次换笛。"
      );
    }
    if (reasons.length === 0) {
      reasons.push("你的回答整体更偏向更宽的音域和更长远的使用。");
    }
  } else {
    if (answers.repertoire === "kids") {
      reasons.push("你主要吹儿歌和课堂入门曲，六孔的音域已经够用。");
    }
    if (answers.range === "basic") {
      reasons.push("你对音域的要求是够用就好，不必一开始就追求最低音。");
    }
    if (answers.experience === "low-cost") {
      reasons.push("先花较少的钱试一试，六孔更容易上手。");
    }
    if (answers.experience === "portable") {
      reasons.push("你更看重轻便、好按，六孔的孔位更少、学习门槛更低。");
    }
    if (reasons.length === 0) {
      reasons.push("你的回答整体更偏向简单、易上手的学习方式。");
    }
  }

  return {
    instrumentType,
    instrumentLabel: isTwelveHole ? "十二孔" : "六孔",
    title: isTwelveHole
      ? "建议从十二孔陶笛开始"
      : "建议从六孔陶笛开始",
    summary: isTwelveHole
      ? "十二孔的音域更宽，能覆盖更多流行、影视和游戏曲，站内可用的版本也更多。"
      : "六孔孔位少、容易上手，先把儿歌和常见旋律吹稳，学习反馈会更快。",
    reasons,
    keyAdvice:
      "第一支建议先选 1=C。等你确定了常吹的曲目，再用音域检测器确认是否需要 1=F 或 1=G 的版本。",
    caveat: isTwelveHole
      ? "如果预算很紧，或者只是给低龄孩子先试试，六孔也完全够用；之后想吹更宽的曲子再换十二孔也不冲突。"
      : "如果以后想吹音域更宽的流行曲或游戏配乐，十二孔会更省力；可以先从六孔入门，等确定长期学再换。",
  };
}

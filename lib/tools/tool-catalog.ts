export const TOOLS_HUB_PATH = "/tools";
export const OCARINA_FINGERING_TOOL_PATH = "/tools/ocarina-fingering";
export const OCARINA_RANGE_CHECKER_TOOL_PATH = "/tools/ocarina-range-checker";
export const JIANPU_TO_FINGERING_PATH = "/tools/jianpu-to-fingering";
export const METRONOME_PATH = "/tools/metronome";
export const OCARINA_TUNER_PATH = "/tools/ocarina-tuner";
export const OCARINA_SELECTOR_PATH = "/tools/ocarina-selector";

export interface ToolCatalogItem {
  href: string;
  name: string;
  description: string;
  tag?: string;
}

/**
 * 工具矩阵的单一清单。
 *
 * 目前用于工具页底部的互链；后续如果加 /tools 工具中心，也可以直接复用。
 */
export const TOOL_CATALOG: readonly ToolCatalogItem[] = [
  {
    href: OCARINA_FINGERING_TOOL_PATH,
    name: "陶笛指法表",
    description: "六孔 / 十二孔 × 1=C/F/G 指法图，可试听、可打印。",
  },
  {
    href: OCARINA_RANGE_CHECKER_TOOL_PATH,
    name: "音域检测器",
    description: "输入歌名或音域，检查你的陶笛能不能完整吹完。",
  },
  {
    href: JIANPU_TO_FINGERING_PATH,
    name: "简谱转指法图",
    description: "粘贴数字简谱，生成逐音指法图，可打印练习。",
    tag: "新",
  },
  {
    href: METRONOME_PATH,
    name: "节拍器",
    description: "30–240 BPM，支持常见拍号、重音和点击测速（Tap Tempo）。",
    tag: "新",
  },
  {
    href: OCARINA_TUNER_PATH,
    name: "陶笛调音器",
    description: "麦克风实时测音高，附带 A4 = 440 Hz 参考音。",
    tag: "新",
  },
  {
    href: OCARINA_SELECTOR_PATH,
    name: "六孔 / 十二孔选笛器",
    description: "回答 3 个问题，得到适合你的第一支陶笛建议。",
    tag: "新",
  },
];

export function getOtherToolItems(currentPath: string): ToolCatalogItem[] {
  return TOOL_CATALOG.filter((item) => item.href !== currentPath);
}

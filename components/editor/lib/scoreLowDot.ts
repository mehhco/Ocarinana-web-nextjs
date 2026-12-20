/**
 * 低音点固定落在当前音符最后一条时值线下方。
 * 时值槽高度按同小节最长的时值预留（用于对齐各音符的歌词行），
 * 所以还要减去多出来的槽高，避免“线多距远、线少粘连”。
 */
export function getLowDotOffsetTop(durationLineCount: number, durationSlotLineCount: number): string {
  return `calc(var(--score-low-dot-offset-${durationLineCount}) - var(--score-duration-slot-${durationSlotLineCount}) + var(--score-duration-slot-${durationLineCount}))`;
}

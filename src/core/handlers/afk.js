import { throttle } from './util.js';

/** Layar AFK "Aku kembali", atau banner in-game "Kamu dianggap AFK." / "Mode Auto nyala." -> "Main sendiri". */
export default {
  id: 'afk',
  scope: 'any',
  priority: 12,
  detect: (ctx) => ctx.dom.findButton(/^(aku kembali|main sendiri)$/),
  async run(ctx, btn) {
    if (!throttle(ctx, 'afk', 2000)) return false;
    ctx.act.click(btn);
    ctx.log.info(`Klik "${ctx.dom.labelOf(btn)}" (AFK).`);
    return true;
  },
};

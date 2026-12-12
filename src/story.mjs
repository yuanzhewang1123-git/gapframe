// A timing story has two snapshots and one explanation. Keep all three coupled
// to source crossings, even when a tie or multiple lead changes break a chase.
import { teamPairs, teams } from './desk.mjs';
import { sec, writeStory } from './model.mjs';

export const liveries = {
  signal: { zh: ['绿车', '蓝车'], en: ['Green', 'Blue'], paint: ['#a9ff04', '#175bff'] },
  sunset: { zh: ['橙车', '青车'], en: ['Orange', 'Teal'], paint: ['#ff5902', '#03d7bb'] },
  orchid: { zh: ['紫车', '黄车'], en: ['Purple', 'Yellow'], paint: ['#b053ff', '#ffca00'] },
  arctic: { zh: ['青车', '粉车'], en: ['Cyan', 'Pink'], paint: ['#00ceff', '#ff2677'] },
};
for (const [key, pair] of Object.entries(teamPairs)) {
  liveries[key] = {
    zh: pair.map((k) => teams[k].name[0]),
    en: pair.map((k) => teams[k].name[1]),
    paint: pair.map((k) => teams[k].paint),
  };
}
export function raceStory(race, analysis, story, lang, palette) {
  const zh = lang === 'zh',
    say = (a, b) => (zh ? a : b);
  const names = liveries[palette][lang];
  const codes = [race.a, race.b];
  const leader = (n) => (n === 0 ? -1 : n > 0 ? 0 : 1);
  const car = (n) => names[leader(n)];
  const duration = (n) => sec(n) + say(' 秒', 's');
  const lap = (n) => say(`第 ${n} 圈`, `Lap ${n}`);
  const near = story.kind === 'near';
  const from = near ? analysis.start : story.from;
  const to = near ? analysis.end : story.to;
  const laps = to.lap - from.lap,
    one = laps === 1;
  const shift = story.change,
    focus = leader(shift);
  const flip = from.gap * to.gap < 0;
  const closing = Math.abs(to.gap) < Math.abs(from.gap);
  const unchanged = from.gap === to.gap;
  const interval = one ? lap(to.lap) : say(`接下来 ${laps} 圈`, `Next ${laps} laps`);
  const cueAt = (p) =>
    !p.gap
      ? say(
          `${lap(p.lap)}结束时，两车计时相同。`,
          `At the end of lap ${p.lap}, the two cars were level.`
        )
      : say(
          `${lap(p.lap)}结束时，${car(p.gap)}领先${car(-p.gap)} ${duration(p.gap)}。`,
          `After lap ${p.lap}, ${car(p.gap)} led ${car(-p.gap)} by ${duration(p.gap)}.`
        );
  const moment = (p) => ({
    point: p,
    focus: leader(p.gap),
    value: p.gap,
    label: lap(p.lap),
    heading: p.gap
      ? say(`${car(p.gap)}先过线`, `${car(p.gap)} in front`)
      : say('两车计时相同', 'Side by side'),
    metric: p.gap ? say('领先', 'Ahead by') : say('相差', 'Gap'),
  });
  const a = moment(from),
    b = moment(to);
  const middle = { point: story.to, focus, value: shift, label: near ? lap(story.to.lap) : interval };
  const card = writeStory(race, analysis, story, lang);
  let title,
    explainer,
    end = cueAt(to);
  if (near) {
    title = shift ? say('两车最接近时', 'Closest gap') : say('两车计时相同', 'Level at the line');
    middle.heading = shift
      ? say('两车最接近', 'Closest at the line')
      : say('两车计时相同', 'Level at the line');
    middle.metric = say('相差', 'Gap');
    explainer = shift
      ? say(
          `两车在${lap(story.to.lap)}末最接近，过线相差 ${duration(shift)}。`,
          `The smallest gap was ${duration(shift)}, at the end of lap ${story.to.lap}.`
        )
      : say(
          `${lap(story.to.lap)}，两车计时相同。`,
          `They were level at the end of lap ${story.to.lap}.`
        );
    card.deck = say(
      `${lap(story.to.lap)}末，相差 ${duration(shift)}`,
      `${lap(story.to.lap)} · ${duration(shift)} apart`
    );
  } else {
    const span = say(one ? '一圈' : `${laps} 圈`, one ? 'one lap' : `${laps} laps`);
    const subject = shift ? car(shift) : '',
      opponent = shift ? car(-shift) : '';
    middle.heading = shift
      ? say(`${subject}比${opponent}`, `${subject} gains`)
      : say('两车用时相同', 'Identical times');
    middle.metric = !shift ? say('相差', 'Gap') : one ? say('快了', '') : say('共快了', '');
    if (shift && !zh) middle.after = 'on ' + opponent;
    explainer = shift
      ? say(
          `${interval}，${subject}比${opponent}${one ? '' : '一共'}快了 ${duration(shift)}。`,
          one
            ? `${subject} was ${duration(shift)} faster than ${opponent} on lap ${to.lap}.`
            : `Over the next ${laps} laps, ${subject} gained ${duration(shift)} on ${opponent}.`
        )
      : say(
          `${interval}，两车用时相同。`,
          one
            ? 'Both cars set the same lap time.'
            : `Both took the same time over the next ${laps} laps.`
        );
    if (flip) {
      title = say(
        `${one ? '只用一圈' : span + '过后'}，${subject}反超`,
        `${one ? 'One lap' : laps + ' laps'}. ${subject} ahead.`
      );
      b.heading = say(`${subject}反超了`, `${subject} moves ahead`);
      end = say(
        `${lap(to.lap)}结束，${subject}反超了！现在领先 ${duration(to.gap)}。`,
        `At the end of lap ${to.lap}, ${subject} was ahead by ${duration(to.gap)}.`
      );
    } else if (!to.gap) {
      title = say(`${lap(to.lap)}，两车计时相同`, `Level at the end of lap ${to.lap}`);
    } else if (unchanged) {
      title = say(`${span}过后，差距不变`, `Same gap after ${span}`);
    } else if (!from.gap) {
      title = say(`从持平到${subject}领先`, `From level to ${subject} ahead`);
    } else if (closing) {
      title = say(`${subject}追近了`, `${subject} closes the gap`);
    } else {
      title = say(`${subject}拉开差距`, `${subject} pulls away`);
    }
    const snapshot = (p) =>
      p.gap
        ? say(`${car(p.gap)}领先 ${duration(p.gap)}`, `${car(p.gap)} by ${duration(p.gap)}`)
        : say('计时相同', 'Level');
    card.deck = snapshot(from) + '   →   ' + snapshot(to);
  }
  const metric = near
    ? say('最小差距', 'Closest gap')
    : !shift
      ? say('用时差', 'Time difference')
      : say(car(shift) + (one ? '单圈快了' : '累计快了'), car(shift) + ' gained');
  const mapping = say(
    `${names[0]}（${codes[0]}）与${names[1]}（${codes[1]}）`,
    `${codes[0]} in ${names[0].toLowerCase()} and ${codes[1]} in ${names[1].toLowerCase()}`
  );
  const cues = [cueAt(from), explainer, end];
  const news =
    say(`${race.zh}。${mapping}展开较量。`, `${race.en} · ${mapping}. `) + cues.join(say('', ' '));
  return {
    ...card,
    title,
    metric,
    cues,
    news,
    beats: [a, middle, b],
    names,
    originalTitle: title,
    focus,
    flip: !near && flip,
  };
}

// Integer milliseconds throughout. A positive gap is an advantage for car A.
// A lap in the import represents a crossing, including any stop already completed.
export const fps = 24,
  clamp = (v, l = 0, h = 1) => Math.min(h, Math.max(l, v)),
  sec = (n) => (Math.abs(n) / 1000).toFixed(3);
export const cars = {
  sf26: { zh: '红车', en: 'Red', code: 'SOL', color: '#ff5747', dark: '#bb2016', name: 'Ferrari' },
  w17: { zh: '银车', en: 'Silver', code: 'RIV', color: '#51dfcc', dark: '#08776d', name: 'Mercedes' },
  mcl40: { zh: '橙车', en: 'Orange', code: 'FOX', color: '#ffa331', dark: '#ae4c00', name: 'McLaren' },
};
export const types = {
  pass: ['赛道超车', 'Overtake', 6, '跟车、抽头、并排、完成超越', 'Close in, pull out and pass'],
  under: ['抢先停站', 'Undercut', 11, '后车先停，争取用新胎追回差距', 'The chaser stops first'],
  over: ['延后停站', 'Overcut', 11, '后车留在赛道，利用多跑的圈数争取时间', 'The chaser stays out'],
  finish: [
    '俯视冲线',
    'Photo finish',
    6,
    '放慢过线一刻，对比两个车头',
    'Compare the noses in slow motion',
  ],
  bend: ['弯道攻防', 'Cornering', 5, '贴弯跟随，沿弧线追近', 'Follow the racing line'],
  chase: ['尾流追击', 'Slipstream', 5, '低机位跟车，观察距离缩短', 'Stay behind the chasing car'],
  start: ['五灯起步', 'Race start', 7, '红灯熄灭，两车先后加速', 'Lights out and the run off the grid'],
};
export const keys = Object.keys(types);
export function preset(kind, patch = {}) {
  if (!types[kind]) throw Error('Shot type not found');
  const d = {
    kind,
    frames: Math.round(fps * types[kind][2]),
    skins: ['sf26', 'w17'],
    names: ['SOL', 'RIV'],
    winner: 0,
    move: 'clear',
    lap:
      kind === 'under' ? 19 : kind === 'over' ? 32 : kind === 'start' ? 1 : kind === 'finish' ? 52 : 42,
    deficit: kind === 'over' ? 900 : 1200,
    gain: kind === 'over' ? 1350 : 1800,
    pitAdv: 0,
    stint: 1,
    gap: 38,
    side: 1,
    cam: 'auto',
    reactA: 165,
    reactB: 275,
    initial: 12,
    closing: 6.2,
    style: 'night',
    source: 'sample',
    caption: '',
    numberSource: 'example',
    label: '',
    ...patch,
  };
  return { ...d, skins: [...d.skins], names: [...d.names] };
}
export const isPit = (s) => s.kind === 'under' || s.kind === 'over';
export function strategic(s) {
  const first = s.kind === 'under' ? 0 : 1;
  const after = s.gain + s.pitAdv - s.deficit;
  return {
    first,
    second: 1 - first,
    after,
    total: s.gain + s.pitAdv,
    initial: -s.deficit,
    success: after > 0,
  };
}
// Clock is in seconds from the start of this shot. The scene slows down for
// tiny gaps. Separation in screen space is illustrative, not GPS or telemetry.
export function finishPlan(s) {
  const seconds = (s.frames - 1) / fps,
    g = s.gap / 1000;
  const slow = g === 0 ? 1 : clamp(Math.floor((seconds * 0.12) / g), 1, 16);
  const dt = g * slow;
  const span = seconds;
  const one = Math.max(0.055, Math.min(span * 0.43, span - Math.min(0.5, span * 0.17) - dt)),
    two = one + dt;
  return { t: s.winner ? [two, one] : [one, two], slow, duration: span, dt };
}
export function constrain(s) {
  s.frames = clamp(Math.round(s.frames), fps * 1, fps * 30);
  if (s.kind === 'finish') s.frames = Math.max(s.frames, Math.ceil((s.gap / 1000 + 0.4) * fps));
  if (s.kind === 'chase' || s.kind === 'bend') s.closing = clamp(s.closing, 6, Math.min(s.initial, 8));
  return s;
}
export function framesAt(list, i = list.length) {
  return list.slice(0, i).reduce((a, b) => a + b.frames, 0);
}
export function locate(list, frame) {
  let delta = 0;
  for (let i = 0; i < list.length; i++) {
    let s = list[i];
    if (frame < delta + s.frames || i === list.length - 1) {
      let local = clamp(frame - delta, 0, s.frames - 1);
      return { index: i, offset: delta, local, t: local / fps, p: local / (s.frames - 1), s };
    }
    delta += s.frames;
  }
}
export function nameOf(s, i, lang) {
  return s.customNames ? s.names[i] : cars[s.skins[i]][lang];
}
export function makeScript(s, lang = 'zh') {
  const cn = lang === 'zh',
    a = nameOf(s, 0, lang),
    b = nameOf(s, 1, lang),
    lead = s.winner ? b : a,
    tail = s.winner ? a : b,
    side = s.side > 0;
  if (s.trace?.group === 'duel')
    return cn
      ? a +
          ' 连续 ' +
          (s.trace.to - s.trace.from + 1) +
          ' 圈紧追 ' +
          b +
          '，最近只差 ' +
          sec(s.trace.closest) +
          ' 秒。'
      : a +
          ' stayed within a second of ' +
          b +
          ' for ' +
          (s.trace.to - s.trace.from + 1) +
          ' laps. The gap fell to ' +
          sec(s.trace.closest) +
          's.';
  if (s.trace?.group === 'exchange')
    return cn
      ? a + ' 和 ' + b + ' 来回换位 ' + s.trace.turns + ' 次，最终 ' + (s.trace.net ? a : b) + ' 在前。'
      : a +
          ' and ' +
          b +
          ' exchanged places ' +
          s.trace.turns +
          ' times, leaving ' +
          (s.trace.net ? a : b) +
          ' ahead.';
  if (s.trace?.group === 'pass' && !s.confirmed)
    return cn
      ? '第 ' + s.lap + ' 圈末，' + a + ' 在 ' + b + ' 前面，随后保持了 ' + s.trace.held + ' 圈。'
      : a +
          ' was ahead of ' +
          b +
          ' at the end of lap ' +
          s.lap +
          ' and stayed ahead for ' +
          s.trace.held +
          ' more laps.';
  if (isPit(s)) {
    const r = strategic(s),
      early = !r.first,
      n = s.stint;
    let how = cn
      ? early
        ? '提前' + n + '圈换胎'
        : '多跑' + n + '圈再停'
      : early
        ? 'pitted ' + n + (n === 1 ? ' lap' : ' laps') + ' earlier'
        : 'stayed out for ' + n + ' more ' + (n === 1 ? 'lap' : 'laps');
    return cn
      ? a +
          '原本落后' +
          sec(s.deficit) +
          '秒，' +
          how +
          '。双方停完，' +
          (r.after ? a + (r.after > 0 ? '领先' : '仍落后') + sec(r.after) + '秒。' : '两车用时相同。')
      : a +
          ' was ' +
          sec(s.deficit) +
          's behind and ' +
          how +
          '. After both stops, ' +
          (r.after
            ? a + (r.after > 0 ? ' led by ' : ' trailed by ') + sec(r.after) + 's.'
            : 'the pair were level.');
  }
  if (s.kind === 'finish')
    return s.gap
      ? cn
        ? lead + '以 ' + sec(s.gap) + ' 秒的优势率先冲线。'
        : lead + ' beat ' + tail + ' to the line by ' + sec(s.gap) + 's.'
      : cn
        ? '两车同时过线。'
        : 'Both cars crossed the line together.';
  if (s.kind === 'pass' && s.move === 'attempt')
    return cn ? a + '尝试超越' + b + '。' : a + ' attempts to overtake ' + b + '.';
  if (s.kind === 'pass' && s.move === 'held')
    return cn
      ? a + '试图超过' + b + '，但' + b + '守住了位置。'
      : a + ' tried to pass, but ' + b + ' held on.';
  if (s.kind === 'pass' && s.move === 'level')
    return cn ? a + '与' + b + '并排前进。' : a + ' pulled alongside ' + b + '.';
  if (s.kind === 'pass' && s.source === 'script' && (!s.sideGiven || !s.lapGiven)) {
    return cn
      ? (s.lapGiven ? '第 ' + s.lap + ' 圈，' : '') +
          a +
          (s.sideGiven ? '从' + (side ? '右' : '左') + '侧抽头，' : '') +
          '超过了' +
          b +
          '。'
      : (s.lapGiven ? 'On lap ' + s.lap + ', ' : '') +
          a +
          ' passed ' +
          b +
          (s.sideGiven ? ' on the ' + (side ? 'right' : 'left') : '') +
          '.';
  }
  if (s.kind === 'pass' && s.source === 'scan')
    return cn
      ? '第 ' + s.lap + ' 圈，' + a + '超过了' + b + '。'
      : 'On lap ' + s.lap + ', ' + a + ' passed ' + b + '.';
  if (s.kind === 'pass')
    return cn
      ? '第 ' + s.lap + ' 圈，' + a + '从' + (side ? '右' : '左') + '侧抽头，超过了' + b + '。'
      : 'Lap ' +
          s.lap +
          '. ' +
          a +
          ' pulled out to the ' +
          (side ? 'right' : 'left') +
          ' and passed ' +
          b +
          '.';
  if (s.kind === 'bend')
    return cn ? '进入弯道，' + a + '紧咬' + b + '。' : a + ' followed ' + b + ' through the bend.';
  if (s.kind === 'chase')
    return cn ? a + '在直道上逐渐逼近' + b + '。' : a + ' closed on ' + b + ' down the straight.';
  if (s.kind === 'start')
    return cn
      ? '五盏红灯熄灭，' +
          (s.reactA === s.reactB ? '两车同时起步。' : (s.reactA < s.reactB ? a : b) + '反应更快。')
      : 'Lights out. ' +
          (s.reactA === s.reactB
            ? 'Both reacted together.'
            : (s.reactA < s.reactB ? a : b) + ' reacted first.');
  return '';
}
// The parser deliberately uses a small, visible vocabulary. A user can
// inspect or change every suggested shot before rendering.
const missed =
  /未能|未遂|无法|没能|没有|失败|没过|守住|未果|并未|未成功|(?<!没)(?:防住|挡住|顶住|化解)|差一点|差点|险些|未(?:完成|超)|没(?:完成|超|能超|成功)|不成功|\b(?:almost|nearly|failed|couldn.t|could not|can.t|cannot|didn.t|never|no pass|did not|doesn.t|unsuccessful|held (?:off|on)|holds? off|denied|blocked|defended)\b/iu;
const explicitPass =
  /反超|超车|超过|超越|超了|超掉|过掉|超到|抽头|并排|并肩|外线|内线|守住|防住|挡住|顶住|overtak|overtook|\bpass(?:es|ed|ing)?\b|side by side|wheel to wheel|alongside|holds? off|held off/iu;
const earlyStop =
  /抢先(?:停|换|进站)|提前.{0,10}(?:停|换胎|进站)|早停|先换胎|先停|先.{0,4}进站|进站窗口|策略反超|pit(?:s|ted)? (?:first|early)|(?:pit(?:s|ted)?|stopp(?:ed|ing)) (?:\d+|one|two|three|four|five|six) laps? earlier/;
const lateStop =
  /晚停|晚进站|晚.{0,9}(?:换胎|停站|进站)|延后.{0,9}(?:进站|停|换胎)|多跑.{0,6}圈|stay(?:s|ed|ing)? out (?:for )?(?:an?|\d+|one) (?:extra |more )?laps?|pits? later|(?:pit(?:s|ted)?|stopp(?:ed|ing)) (?:\d+|one|two|three|four|five|six) laps? later/;
const lineFlag =
  /冲线|过线|终点|方格旗|险胜|撞线|完赛|同时抵达|finish|chequered|checkered|dead heat|\b(?:at|to|over|across|cross(?:es|ed|ing)?) the line\b|wins? by|won by/;
const wantsPass =
  /想要|准备|尝试|试图|寻求|意图|试着|伺机|试探|计划|可能|欲超|想超|\b(?:may|might|wants? to|tri(?:es|ed)|try(?:ing)?|attempt(?:s|ed|ing)?|looks? to|going to|hopes? to|aims? to)\b/;
const completedPass =
  /完成(?:了)?(?:反超|超车|超越)|成功(?:了)?(?:过掉|超越|反超|超过|超车)|最终.{0,6}(?:超过|反超|超越|超了)|(?:finally|successfully|and) (?:pass(?:es|ed)|overtook|overtakes)/;
function classify(s) {
  if (/under[\s-]*cut/.test(s)) return 'under';
  if (/over[\s-]*cut/.test(s)) return 'over';
  if (lateStop.test(s)) return 'over';
  if (earlyStop.test(s)) return 'under';
  if (lineFlag.test(s)) return 'finish';
  if (/熄灭|起跑|发车|起步|红灯|lights? out|start(?:ing)? grid|race start|launch/.test(s))
    return 'start';
  if (explicitPass.test(s)) return 'pass';
  if (/弯道|入弯|出弯|弯角|号弯|个弯|弯中|弯心|弯里|corner|bend|apex|turn\s*\d/.test(s)) return 'bend';
  if (
    /尾流|紧跟|紧追|逼近|咬住|紧咬|身后|跟车|追击|跟随|追上|追赶|追近|缩短|chase|slipstream|follows?|close[sd]? (?:on|in)/.test(
      s
    )
  )
    return 'chase';
  return '';
}
// Bind verbs to their local subject, rather than to the first driver in the entire sentence.
function subjectAt(s, mentions, where) {
  if (where < 0) return null;
  const prefix = s.slice(0, where);
  const start = Math.max(prefix.search(/[^,;。!?]*$/u), prefix.lastIndexOf(' but ') + 1);
  const compare = prefix.lastIndexOf('比');
  const actor = mentions.findLast((m) => m.at >= start && m.at < (compare >= start ? compare : where));
  return actor?.who ?? null;
}
function shotSubject(s, kind, mentions) {
  if (kind === 'pass') {
    const defend = s.search(/守住|防住|挡住|顶住|holds? off|held off|held on|defended/);
    const defender = subjectAt(s, mentions, defend);
    if (defender !== null) return 1 - defender;
    if (mentions.length > 1) {
      const [first, next] = mentions,
        between = s.slice(first.at, next.at);
      if (/被|让|(?:passed|overtaken) by/.test(between)) return next.who;
    }
    const verb = s.search(/反超|超过|超车|超越|超了|过掉|抽头|overtak|overtook|\bpass(?:es|ed|ing)?\b/);
    return subjectAt(s, mentions, verb) ?? 0;
  }
  if (kind !== 'under' && kind !== 'over') return 0;
  const event = s.search(kind === 'under' ? earlyStop : lateStop);
  const vehicle = subjectAt(s, mentions, event);
  // "Red was 1.2s behind Silver and pitted early" names the rival last.
  const deficit = s.search(/落后|trails?|trailed|behind/);
  if (deficit >= 0 && deficit < event && !/[,;。!?]/.test(s.slice(deficit, event)))
    return subjectAt(s, mentions, deficit) ?? 0;
  if (vehicle !== null) return vehicle;
  const named = s.search(kind === 'under' ? /under[\s-]*cut/ : /over[\s-]*cut/);
  if (deficit >= 0 && deficit < named && !/[,;。!?]/.test(s.slice(deficit, named)))
    return subjectAt(s, mentions, deficit) ?? 0;
  const challenger = subjectAt(s, mentions, named);
  if (challenger !== null) return challenger;
  if (
    kind === 'over' &&
    mentions.length > 1 &&
    /停站|进站|换胎|pits?/.test(s.slice(mentions[0].at, mentions[1].at))
  )
    return 1;
  return 0;
}
function passMove(s) {
  if (/没能守住|未能守住|没有守住|failed to defend/.test(s)) return 'clear';
  if (missed.test(s)) return 'held';
  if (
    /并排|并肩|side by side|wheel to wheel|alongside/.test(s) &&
    !/反超|超车|超越|超过|超了|完成|overtook|overtakes?|passes|passed/.test(s)
  )
    return 'level';
  if (
    !completedPass.test(s) &&
    (wantsPass.test(s) ||
      !/反超|超车|超越|超过|超了|超掉|过掉|超到|overtak|overtook|\bpass(?:es|ed|ing)?\b/.test(s))
  )
    return 'attempt';
  return 'clear';
}
function raceValues(s) {
  const matches = [
    ...s.matchAll(/(?<![\d.])(\d+(?:[.,]\d+)?|\.\d+)\s*(毫秒|秒|ms\b|s\b|seconds?\b)/giu),
  ];
  return matches.map((m, i) => {
    const left = s
      .slice(i ? matches[i - 1].index + matches[i - 1][0].length : 0, m.index)
      .trim()
      .slice(-50);
    const right = s
      .slice(m.index + m[0].length, matches[i + 1]?.index)
      .trim()
      .slice(0, 32);
    const roles = [
      ...left.matchAll(
        /仍然?落后|依然落后|仅落后|只落后|还(?:差|落后)|只差|落后|差距|相差|deficit|trailing|trailed|trails|gap|追回|净赚|快了?|赚回|追了|追近|追回了|缩短了?|挣回|抢回|赚了|gain(?:s|ed|ing)?|quicker|faster|领先|反超了?|ahead|led|lead(?:s)?|慢了?|损失|丢了|lost|loses/giu
      ),
    ];
    const word = roles.at(-1),
      key = word?.[0] || '';
    let role = /追回|净赚|快|赚回|追了|追近|缩短|挣回|抢回|赚了|gain|quicker|faster/.test(key)
      ? 'gain'
      : /慢|损失|丢了|lost|loses/.test(key)
        ? 'loss'
        : /仍然?落后|依然落后|仅落后|只落后|还(?:差|落后)|只差/.test(key)
          ? 'behind'
          : /^(?:领先|反超|ahead|led|lead)/.test(key)
            ? 'ahead'
            : key
              ? 'deficit'
              : /^(?:ahead|in front)/.test(right)
                ? 'ahead'
                : /^(?:faster|quicker|gained)/.test(right)
                  ? 'gain'
                  : /^behind/.test(right)
                    ? i === 0
                      ? 'deficit'
                      : 'behind'
                    : '';
    if (
      /(?:进站|停站|换胎|过站|维修区|pit[ -](?:stop|lane)).{0,7}(?:慢|快|slower|faster|quicker)/.test(
        left
      )
    ) {
      role = /慢|slower/.test(left) ? 'pitLoss' : 'pitGain';
    }
    const precise = Number(m[1].replace(',', '.')) * (/ms|毫秒/.test(m[2]) ? 1 : 1000);
    const n = Math.round(precise);
    if (!Number.isSafeInteger(n) || Math.abs(n - precise) > 1e-6)
      throw Error(
        '请用整数毫秒，或最多三位小数的秒数。 / Use whole milliseconds or seconds to three decimals.'
      );
    return {
      n,
      left,
      right,
      role,
      at: m.index,
      verb: word ? s.lastIndexOf(left, m.index) + word.index : m.index,
    };
  });
}
const conflict = () => {
  throw Error(
    '请核对解说中的时间差、进站损失和最终结果，三者不一致。 / Check the gaps, pit-loss difference and stated outcome.'
  );
};
function applyFinish(x, s, values, mentions) {
  // A time at the start of the sentence need not be the winning margin.
  // Neither penalties nor an earlier deficit belongs to the photo finish.
  const candidates = values.filter((v) => {
    const local = v.left.split(/[,;。!?]/).at(-1);
    if (/罚|penalt|penali[sz]/.test(local) || /^(?:的?罚|penalt)/.test(v.right)) return false;
    if (
      /原本|之前|赛前|此前|曾经|一度|originally|initially|earlier|previous|before/.test(local) &&
      !lineFlag.test(local)
    )
      return false;
    if (/^(?:behind .{0,12})?before|^.+(?:但|最终).{0,12}率先/.test(v.right) && !lineFlag.test(local))
      return false;
    return true;
  });
  const margin =
    candidates.find(
      (v) =>
        lineFlag.test(v.left.split(/[,;。!?]/).at(-1)) || lineFlag.test(v.right.split(/[,;。!?]/)[0])
    ) || candidates.at(-1);
  if (margin) {
    if (margin.n > 5000)
      throw Error(
        '冲线镜头适合 0–5 秒的差距，请核对单位或改用追车镜头。 / Use a 0–5 second finish margin or choose a chase shot.'
      );
    x.gap = margin.n;
    x.numberSource = 'text';
  }
  if (/同时(?:冲线|过线)|同一时间|同一时刻|dead heat|crossed (?:the line )?together/.test(s)) {
    if (margin?.n) conflict();
    x.gap = 0;
    x.numberSource = 'text';
    return;
  }
  const local = margin ? margin.left.split(/[,;。!?]/).at(-1) : '';
  const after = margin ? margin.right.split(/[,;。!?]/)[0] : '';
  const opposed =
    /惜败|不敌|came second|落后|慢(?:了)?|晚了|未能率先|没能率先|trails?|trailed|behind|lost (?:by|to)|second to|slower|later/;
  const passive = /被.{0,24}(?:击败|战胜|超过|甩开)|was (?:beaten|defeated) by/;
  const ahead =
    /率先|首先|领先|险胜|反超|获胜|赢了|胜出|优势|快(?:了)?|comes? first|ahead|wins? by|won by|beats? |led |first/;
  if (passive.test(s)) {
    x.winner = 1;
    return;
  }
  // For "A trails B by X" choose the subject of the verb, not its object.
  const actor = subjectAt(s, mentions, margin?.at ?? -1);
  if (margin && (opposed.test(local) || /^(?:behind|slower|later)/.test(after))) {
    const point = local.search(opposed);
    const trailing =
      point >= 0 ? subjectAt(s, mentions, s.lastIndexOf(local, margin.at) + point) : actor;
    x.winner = 1 - (trailing ?? 0);
    return;
  }
  if (margin && ahead.test(local + ' ' + after)) {
    const point = local.search(ahead);
    const leading = point >= 0 ? subjectAt(s, mentions, s.lastIndexOf(local, margin.at) + point) : actor;
    x.winner = leading ?? 0;
    return;
  }
  // No direct numerical cue. Prefer the final statement to historical context.
  const winning = [...s.matchAll(/率先|首先|领先|险胜|获胜|赢了|wins? by|won by|ahead|first/gu)].at(-1);
  if (winning && !/没能率先|未能率先/.test(s)) {
    x.winner = subjectAt(s, mentions, winning.index) ?? 0;
    return;
  }
  if (opposed.test(s)) x.winner = 1 - (subjectAt(s, mentions, s.search(opposed)) ?? 0);
  else x.winner = actor ?? 0;
}
// Recognise only an explicit clock label immediately before a duration.
// "换胎后追回" and "pit lane faster by" remain comparisons, never clocks.
const boxLabel =
  /(?:换胎(?:作业)?|停车(?:作业|静止)?|静止(?:作业)?)(?:用时|时间|耗时|时长)?$|\b(?:stationary(?: service)?|service|tyre change|tire change|box time)(?: time| duration)?$/u;
const laneLabel =
  /(?:过站|维修区通行|通过维修区|维修区总)(?:总计|总时间|总用时|时间|用时|耗时|时长)?$|\b(?:(?:pit[ -])?lane (?:total|time|duration)|total (?:pit[ -])?lane time|pit[ -]lane)$/u;
function strategyValues(x, s, values, mentions, chaser) {
  const stops = [0, 1].map(() => ({ box: null, lane: null, before: '', after: '', source: '' }));
  const remaining = [];
  let previous = null;
  for (const v of values) {
    const label = v.left.replace(/\s*(?:[:=]|为|花了|用了|\b(?:of|was|is|took))?\s*[+−-]?\s*$/u, '');
    const key = boxLabel.test(label) ? 'box' : laneLabel.test(label) ? 'lane' : '';
    if (key) {
      const named = subjectAt(s, mentions, v.at);
      // Consecutive labels can share one driver. An intervening gap or gain
      // breaks that association. Never guess between two possible subjects.
      let who = named ?? previous;
      if (who === null) {
        const earlier = new Set(mentions.filter((m) => m.at < v.at).map((m) => m.who));
        if (earlier.size === 1) who = [...earlier][0];
      }
      if (who === null)
        throw Error('请在停车或过站时间前注明车手。 / Name the driver before the stop clock.');
      const visit = stops[who === chaser ? 0 : 1];
      if (
        v.n < 1 ||
        v.n > 1800000 ||
        /[+−-]\s*$/u.test(v.left) ||
        (visit[key] !== null && visit[key] !== v.n)
      )
        throw Error('请核对停车或过站时间。 / Check the stop clocks and repeated values.');
      visit[key] = v.n;
      visit.source = 'script';
      if (visit.box !== null && visit.lane !== null && visit.box > visit.lane)
        throw Error('过站总时间不能少于停车作业时间。 / Lane time must include stationary service.');
      previous = who;
      continue;
    }
    previous = null;
    const local = v.left.split(/[,;。!?]/u).at(-1);
    const net =
      /净(?:赚|得|收益|增益|追回|变化|损失)|(?:总共|合计|总计)(?:追回|赚|损失)|\b(?:net|overall|total) (?:gain|loss|change)|\bnet\s*[:=]?\s*[+−-]?$/u.test(
        local
      ) || /^(?:net|overall|in total)\b/u.test(v.right);
    const loss = v.role === 'loss' || /净损失|\bloss\b|[−-]\s*$/u.test(local);
    remaining.push(net ? { ...v, net: true, role: loss ? 'loss' : 'gain' } : v);
  }
  if (stops.some((r) => r.source)) x.stops = stops;
  return remaining;
}
function applyStrategy(x, s, values, mentions, chaser) {
  values = strategyValues(x, s, values, mentions, chaser);
  const subject = (v) => subjectAt(s, mentions, v.verb) ?? chaser;
  const signed = (v, positive) => v.n * (positive ? 1 : -1) * (subject(v) === chaser ? 1 : -1);
  const pits = values.filter((v) => v.role === 'pitGain' || v.role === 'pitLoss');
  const gains = values.filter((v) => v.role === 'gain' || v.role === 'loss');
  const gaps = values.filter((v) => !['gain', 'loss', 'pitGain', 'pitLoss'].includes(v.role));
  const gain = gains[0],
    pit = pits[0],
    hasNet = gains.some((v) => v.net);
  const lane = x.stops?.every((r) => r.lane !== null) ? x.stops[1].lane - x.stops[0].lane : null;
  const first = gaps[0];
  const deficit =
    first &&
    (first.role === 'deficit' ||
      !first.role ||
      (first.role === 'ahead' &&
        subject(first) !== chaser &&
        (gaps.length > 1 || gain?.at > first.at || /原本|最初|initially|before/.test(first.left))))
      ? first
      : null;
  const end = gaps.at(-1) !== deficit ? gaps.at(-1) : null;
  const tied = /用时相同|正好持平|打平|双方并列|were level|remain level|tied on time/.test(s);
  const finish = end ? signed(end, end.role === 'ahead') : tied ? 0 : null;
  if (deficit) x.deficit = deficit.n;
  if (lane !== null) x.pitAdv = lane;
  else if (pit) x.pitAdv = signed(pit, pit.role === 'pitGain');
  if (x.stops || hasNet) {
    x.lossKnown = lane !== null || !!pit;
    if (pits.some((v) => signed(v, v.role === 'pitGain') !== x.pitAdv)) conflict();
  }
  if (gain) {
    // For a stated net change, remove the lane component here so strategic()
    // adds it back exactly once. Stationary service is already inside the lane.
    const pace = (v) => signed(v, v.role === 'gain') - (v.net ? x.pitAdv : 0);
    x.gain = pace(gain);
    if ((x.stops || hasNet) && gains.some((v) => pace(v) !== x.gain)) conflict();
    if (deficit) x.numberSource = 'text';
    if (finish !== null) {
      if (deficit && strategic(x).after !== finish) conflict();
      if (!deficit) {
        x.deficit = x.gain + x.pitAdv - finish;
        x.numberSource = 'inferred';
      }
    }
  } else if (finish !== null) {
    x.gain = x.deficit + finish - x.pitAdv;
    if (deficit) x.numberSource = 'inferred';
  } else if (pit || x.stops) x.gain = 0;
  else if (missed.test(s) || /仍落后|didn.t work/.test(s)) x.gain = x.deficit - 300 - x.pitAdv;
  // A pace claim with incomplete lane clocks cannot settle the result alone.
  if (x.stops && !x.lossKnown && !hasNet && finish === null) x.numberSource = 'illustrative';
  const outcome = strategic(x).after;
  const failed =
    /(?:未能|没有|没能|未|无法)(?:完成)?(?:反超|超过|超越|超车)|守住(?:了)?(?:位置|领先)|策略失败|(?:undercut|overcut)(?: attempt)? (?:failed|didn.t work)|failed to (?:pass|overtake)/.test(
      s
    );
  const passed =
    /最终反超|成功(?:完成)?反超|完成了?反超|came out ahead|(?:undercut|overcut) succeeded/.test(s);
  if ((failed && outcome > 0) || (passed && !failed && outcome <= 0)) conflict();
  if (x.deficit < 0) conflict();
  if (x.deficit > 10000 || Math.abs(x.gain) > 10000 || Math.abs(x.pitAdv) > 10000)
    throw Error(
      '请核对停站差距、配速收益和停站差值，各项支持 10 秒以内。 / Use strategy values within 10 seconds.'
    );
  if (
    /(?:早|晚|提前|多跑|延后|先停|早停|晚停)了?\s*(?:[零七八九十0789]|\d{2,})\s*圈|\b(?:[0789]|\d{2,})\s*(?:more |extra )?laps? (?:earlier|later)/.test(
      s
    )
  )
    throw Error('停站间隔为 1–6 圈，请核对圈数。 / Use a stop interval of 1–6 laps.');
  const interval = s.match(
    /(?:早|晚|提前|多跑|延后|先停|早停|晚停)了?\s*([一二两三四五六1-6])\s*圈|(?:\b)([1-6]|one|two|three|four|five|six)\s*(?:more |extra )?laps?(?: earlier| later)?/i
  );
  if (interval) {
    let v = interval[1] || interval[2];
    x.stint =
      Number(v) ||
      {
        一: 1,
        二: 2,
        两: 2,
        三: 3,
        四: 4,
        五: 5,
        六: 6,
        one: 1,
        two: 2,
        three: 3,
        four: 4,
        five: 5,
        six: 6,
      }[v];
  }
}
export function shotFor(raw, patch = {}) {
  const text = raw.trim(),
    s = text.normalize('NFKC').toLowerCase(),
    match = classify(s),
    kind = match || 'chase';
  if (text.length > 1500 || text.includes('-->'))
    throw Error('请缩短单条解说。 / Shorten this cue (1500 characters max).');
  const lap = +(
    s
      .match(/第\s*(\d{1,3})\s*圈|(?:lap\s*|^l)(\d{1,3})\b/i)
      ?.slice(1)
      .find(Boolean) || 0
  );
  const values = raceValues(s),
    codes = [],
    ordered = [];
  for (const m of s.matchAll(
    /银车|银箭|梅赛德斯|奔驰|\bsilver\b|mercedes|红车|法拉利|\bred\b|ferrari|橙车|迈凯伦|\borange\b|mclaren|papaya/giu
  )) {
    const k = /银|梅赛德斯|奔驰|silver|mercedes/.test(m[0])
      ? 'w17'
      : /橙|迈凯伦|orange|papaya/.test(m[0])
        ? 'mcl40'
        : 'sf26';
    if (!codes.includes(k)) codes.push(k);
    ordered.push([m.index, k, m[0].length]);
  }
  const skins = codes.length
    ? [codes[0], codes[1] || (codes[0] === 'w17' ? 'sf26' : 'w17')]
    : [...(patch.skins || ['sf26', 'w17'])];
  // An explicit pair of driver codes overrides generic car names. A code
  // never implies a real team. A pair shares its colours across the script.
  const knownCodes = [
    ...new Set(
      (text.match(/\b[A-Z]{3}\b/g) || []).filter(
        (str) =>
          ![
            'LAP',
            'PIT',
            'BOX',
            'DRS',
            'RED',
            'OUT',
            'CAR',
            'SRT',
            'AND',
            'THE',
            'WIN',
            'DNF',
            'VSC',
            'WET',
            'TYR',
            'RPM',
            'GAP',
            'NET',
            'END',
            'LED',
            'AIR',
            'YEL',
            'OLD',
            'NEW',
            'KPH',
            'MPH',
            'MIX',
            'GPX',
            'AER',
            'WON',
          ].includes(str)
      )
    ),
  ];
  const custom = knownCodes.length === 2;
  const mentions = custom
    ? [...text.normalize('NFKC').matchAll(/\b[A-Z]{3}\b/g)]
        .filter((m) => knownCodes.includes(m[0]))
        .map((m) => ({ at: m.index, who: knownCodes.indexOf(m[0]) }))
    : ordered.map(([at, key]) => ({ at, who: skins.indexOf(key) })).filter((m) => m.who >= 0);
  const chaser = shotSubject(s, kind, mentions);
  if (chaser === 1) {
    if (custom) knownCodes.reverse();
    else skins.reverse();
  }
  const x = preset(kind, {
    ...patch,
    caption: text,
    source: 'script',
    numberSource: 'illustrative',
    unmatched: !match,
    skins,
    customNames: custom,
    names: custom ? knownCodes : skins.map((k) => cars[k].code),
    lapGiven: !!lap,
    sideGiven: /左侧|左边|右侧|右边|\bleft\b|\bright\b/.test(s),
  });
  if (lap) x.lap = lap;
  if (/左侧|左边|\bleft\b/.test(s)) x.side = -1;
  if (kind === 'pass') {
    if (x.sideGiven) x.numberSource = 'text';
    x.move = passMove(s);
  }
  if (kind === 'finish') applyFinish(x, s, values, mentions);
  if (isPit(x)) applyStrategy(x, s, values, mentions, chaser);
  if (kind === 'start' && values.length >= 2 && values.slice(0, 2).every((v) => v.n <= 950)) {
    x.reactA = values[0].n;
    x.reactB = values[1].n;
    x.numberSource = 'text';
  }
  if (kind === 'chase' || kind === 'bend') {
    const meters = [...s.matchAll(/(\d{1,2}(?:\.\d)?)\s*(?:米|m\b|met(?:res|ers)\b)/g)].map(
      (m) => +m[1]
    );
    if (meters.length === 2 && meters[0] >= 8 && meters[0] <= 18 && meters[1] >= 6 && meters[1] <= 8) {
      x.initial = meters[0];
      x.closing = meters[1];
      x.numberSource = 'text';
    }
  }
  return constrain(x);
}
function clauses(sentence) {
  const parts = sentence.trim().split(/(?<=[，,；;])\s*(?!\d)/u),
    rows = [];
  let line = '',
    prev = '';
  for (let segment of parts) {
    const next = classify(segment.normalize('NFKC').toLowerCase());
    const strategies = ['under', 'over'];
    const sameStrategy =
      strategies.includes(prev) &&
      next === 'pass' &&
      !/赛道|直道|弯道|on track|on the straight/i.test(segment);
    const continuous = (prev === 'bend' && next === 'chase') || (prev === 'chase' && next === 'bend');
    const anotherMove =
      next === 'pass' &&
      prev === 'pass' &&
      /下一圈|次圈|第\s*\d+\s*圈|随后|随即|接着|又反超|马上反超|夺回|next lap|one lap later|then|repass|passes? back|takes? it back/i.test(
        segment
      );
    const sameWindow =
      strategies.includes(prev) &&
      strategies.includes(next) &&
      !/下一圈|第\s*\d+\s*圈|另一次|另一场|later on lap|on lap\s*\d+/i.test(segment) &&
      !(/under[\s-]*cut|over[\s-]*cut/i.test(line) && /under[\s-]*cut|over[\s-]*cut/i.test(segment));
    if (
      line &&
      next &&
      prev &&
      (prev !== next || anotherMove) &&
      !sameStrategy &&
      !sameWindow &&
      !continuous
    ) {
      rows.push(line.trim().replace(/[，,；;]$/u, ''));
      line = '';
      prev = '';
    }
    line += line && /[,;]$/.test(line) ? ' ' + segment : segment;
    if (!prev && next) prev = next;
  }
  if (line.trim()) rows.push(line.trim());
  return rows;
}
export function parseScript(raw, patch = {}) {
  if (!raw?.trim() || raw.length > 10000) throw Error('请输入 1–10000 字。 / Check the script length.');
  let lines = raw
    .replace(/\r/g, '')
    .split(/\n+|(?<=[。！？!?])\s*|(?<=\.)\s+(?=[A-Za-z])/gu)
    .map((x) => x.trim())
    .filter(Boolean);
  const joined = [];
  for (let i = 0; i < lines.length; i++) {
    let text = lines[i];
    if (
      i + 1 < lines.length &&
      /^(冲线|发车|最后一圈|起步|五灯熄灭|lights out|finish)[!！。.]?$/i.test(text)
    )
      text += ' ' + lines[++i];
    // "After both stops" is a result for the preceding window, not a new chase.
    if (
      joined.length &&
      /^(?:双方停完|两车都(?:已|完成|停)|出站后|两车均|after both stops)/i.test(text) &&
      ['under', 'over'].includes(classify(joined.at(-1).normalize('NFKC').toLowerCase())) &&
      !lineFlag.test(text.toLowerCase())
    ) {
      joined[joined.length - 1] += ' ' + text;
    } else joined.push(...clauses(text));
  }
  if (!joined.length || joined.length > 24) throw Error('每次至多 24 个镜头。 / Up to 24 shots.');
  return keepContinuity(joined.map((x) => shotFor(x, patch)));
}
function keepContinuity(shots) {
  let lastLap = 0;
  const byName = new Map();
  for (const s of shots) {
    if (s.customNames) {
      let [a, b] = s.names;
      if (!byName.has(a))
        byName.set(
          a,
          Object.keys(cars).find((k) => k !== byName.get(b))
        );
      if (!byName.has(b))
        byName.set(
          b,
          Object.keys(cars).find((k) => k !== byName.get(a))
        );
      s.skins = [byName.get(a), byName.get(b)];
      if (s.skins[0] === s.skins[1]) s.skins[1] = Object.keys(cars).find((k) => k !== s.skins[0]);
    }
    if (s.lapGiven) lastLap = s.lap;
    else if (lastLap) {
      if (/下一圈|次圈|next lap|one lap later/i.test(s.caption)) lastLap = Math.min(lastLap + 1, 999);
      s.lap = lastLap;
      s.lapGiven = true;
    }
  }
  return shots;
}

export function stamp(frame) {
  const m = Math.round((frame / fps) * 1000),
    pad = (v, n = 2) => String(v).padStart(n, '0');
  return (
    pad(Math.floor(m / 3600000)) +
    ':' +
    pad(Math.floor(m / 60000) % 60) +
    ':' +
    pad(Math.floor(m / 1000) % 60) +
    ',' +
    pad(m % 1000, 3)
  );
}
export function subtitleWindow(s) {
  const [a, b] = s.captionWindow || [0, 1];
  const start = clamp(Math.round(a * s.frames), 0, s.frames - 1);
  return { start, end: clamp(Math.round(b * s.frames), start + 1, s.frames) };
}
// Preserve authored script cues, including pauses. In generated cuts, the
// first cue of each shot carries its provenance even as a standalone SRT.
export function sourceTag(s, lang) {
  if (s.archive) return lang === 'zh' ? '[OpenF1 计时重建] ' : '[OpenF1 timing reconstruction] ';
  if (!s.imported && (s.source === 'scan' || s.source === 'sample'))
    return lang === 'zh' ? '[模拟赛] ' : '[Simulated] ';
  return '';
}
export function formatSrt(list, lang = 'zh') {
  const out = [];
  let pos = 0;
  for (let s of list) {
    const t = sourceTag(s, lang) + (s.caption || makeScript(s, lang));
    let last = pos + s.frames;
    const { start, end } = subtitleWindow(s);
    out.push(out.length + 1 + '\n' + stamp(pos + start) + ' --> ' + stamp(pos + end) + '\n' + t);
    pos = last;
  }
  return out.join('\n\n') + '\n';
}
export function parseSrt(str, patch = {}) {
  const fail = () => {
    throw Error(
      '请检查 SRT 时间，字幕不能重叠，单镜头含空档 1–30 秒。 / Use non-overlapping SRT. Each shot including gaps must be 1–30 s.'
    );
  };
  const frame = (t) => {
    let m = t.match(/^(\d\d):([0-5]\d):([0-5]\d)[,.](\d{3})$/);
    if (!m) fail();
    return Math.round((+m[1] * 3600 + m[2] * 60 + +m[3] + m[4] / 1000) * fps);
  };
  let end = 0;
  const blocks = str.trim().split(/\r?\n\s*\r?\n/);
  if (blocks.length > 24 || str.length > 30000) fail();
  const entries = blocks.map((block) => {
    const ls = block.split(/\r?\n/);
    if (!/^\d+$/.test(ls[0].trim()) || !ls[1]?.includes('-->') || !ls[2]) fail();
    const pieces = ls[1].trim().split(/\s*-->\s*/);
    if (pieces.length !== 2) fail();
    const [a, b] = pieces.map(frame);
    if (a < end || b <= a || b - a > 30 * fps) fail();
    end = b;
    return { a, b, text: ls.slice(2).join(' ') };
  });
  // The first shot covers initial silence, and each visual continues to the
  // next cue. The caption itself remains blank across the original pauses.
  const shots = entries.map(({ a, b, text }, i) => {
    const start = i === 0 ? 0 : a;
    const stop = entries[i + 1]?.a ?? b;
    const x = shotFor(text, patch);
    x.frames = stop - start;
    if (x.frames < fps || x.frames > 30 * fps) fail();
    if (x.kind === 'finish' && x.frames < (x.gap / 1000 + 0.4) * fps) fail();
    if (a !== start || b !== stop) x.captionWindow = [(a - start) / x.frames, (b - start) / x.frames];
    return x;
  });
  return keepContinuity(shots);
}
const header = 'session,lap,driver,elapsed_s,pit,pit_loss_s,flag,pass_on';
const clockHeader = header + ',stationary_s,pit_lane_s';
export function makeWeekend() {
  const signs = ['SOL', 'RIV', 'BEX', 'ARO', 'KEI', 'VIN', 'LUX', 'SKY', 'ION', 'QIN'];
  const lines = [header];
  for (let l = 1; l <= 52; l++) {
    const gaps = [
      l < 19 ? -1200 : l === 19 ? -21200 : l < 40 ? 600 : Math.round(600 - ((l - 40) * 562) / 12),
      l < 12 ? -485 : 372,
      l < 32 ? -900 : l === 32 ? 19100 : 450,
      l < 39 ? -525 : 750,
      1900,
    ];
    for (let j = 0; j < 5; j++)
      for (let v = 0; v < 2; v++) {
        const k = 2 * j + v,
          car = signs[k];
        const stop = j === 0 ? 19 + v : j === 2 ? 33 - v : 26;
        let elapsed = l * 88750 + 9200 * j + Math.round(260 * Math.sin(l * 0.6 + j)) + (v ? gaps[j] : 0);
        elapsed += (j === 0 ? l >= 19 : j === 2 ? l >= 33 : l >= 26) ? 20000 : 0;
        lines.push(
          [
            'BAY',
            l,
            car,
            (elapsed / 1000).toFixed(3),
            +(l === stop),
            l === stop ? '20.000' : '',
            'G',
            l === 12 && car === 'BEX' ? 'ARO' : '',
          ].join(',')
        );
      }
  }
  return lines.join('\n') + '\n';
}
export function readRace(csv) {
  if (csv.length > 2_000_000) throw Error('CSV too large');
  let lines = csv.trim().split(/\r?\n/);
  const columns = lines.shift().toLowerCase().trim();
  const hasClocks = columns === clockHeader;
  if (columns !== header && !hasClocks)
    throw Error('请使用模板列名 / Expected ' + header + ' or ' + clockHeader);
  if (lines.length < 2 || lines.length > 25000) throw Error('需要 2–25000 行。 / Check row count.');
  let session = '',
    seen = new Set(),
    drivers = new Set();
  const fail = (i) => {
    throw Error(
      '第 ' + (i + 2) + ' 行格式有误、重复或混场。 / Invalid, mixed or duplicate row ' + (i + 2)
    );
  };
  const rows = lines.map((line, i) => {
    const span = line.split(',').map((v) => v.trim().toUpperCase());
    if (span.length !== (hasClocks ? 10 : 8)) fail(i);
    const [race, l, car, t, p, cost, flag, pass, stationary, lane] = span,
      lap = +l;
    const code = /^[A-Z][A-Z0-9]{1,7}$/,
      clock = /^\d{1,6}(?:\.\d{1,3})?$/;
    if (
      !/^[A-Z0-9_-]{1,32}$/.test(race) ||
      !code.test(car) ||
      !(/^\d{1,3}$/.test(l) && lap > 0) ||
      !clock.test(t) ||
      !(+t > 0) ||
      !['0', '1'].includes(p) ||
      !['G', 'SC', 'VSC', 'RED', 'Y', 'PEN', 'UNK'].includes(flag) ||
      (pass && (!code.test(pass) || pass === car)) ||
      (cost && (p !== '1' || !clock.test(cost) || +cost > 160)) ||
      [stationary, lane].some((v) => v && (p !== '1' || !clock.test(v) || +v <= 0 || +v > 1800)) ||
      (stationary && lane && +stationary > +lane)
    )
      fail(i);
    if (session && race !== session) fail(i);
    session = race;
    const key = car + '_' + lap;
    if (seen.has(key)) fail(i);
    seen.add(key);
    drivers.add(car);
    return {
      race,
      lap,
      car,
      elapsed: Math.round(+t * 1000),
      pit: p === '1',
      loss: cost ? Math.round(+cost * 1000) : null,
      ...(stationary ? { stopMs: Math.round(+stationary * 1000) } : {}),
      ...(lane ? { pitMs: Math.round(+lane * 1000) } : {}),
      ...(stationary || lane ? { stopSource: 'CSV' } : {}),
      flag,
      pass,
      i,
    };
  });
  if (drivers.size < 2 || drivers.size > 32) throw Error('需要 2–32 位车手 / Use 2–32 drivers.');
  const previous = new Map();
  rows.sort((a, b) => a.lap - b.lap || a.elapsed - b.elapsed);
  for (const r of rows) {
    if (
      (previous.has(r.car) && previous.get(r.car) >= r.elapsed) ||
      (r.pass && (!drivers.has(r.pass) || !seen.has(r.pass + '_' + r.lap)))
    )
      fail(r.i);
    previous.set(r.car, r.elapsed);
  }
  return rows;
}
export function scanRace(rows, { complete = true } = {}) {
  if (!rows.length) return [];
  const by = new Map(),
    drivers = new Set();
  for (const r of rows) {
    if (!by.has(r.lap)) by.set(r.lap, new Map());
    by.get(r.lap).set(r.car, r);
    drivers.add(r.car);
  }
  const laps = [...by.keys()].sort((a, b) => a - b),
    out = [];
  const get = (l, i) => by.get(l)?.get(i);
  const gap = (l, i, j) => get(l, j).elapsed - get(l, i).elapsed;
  const clean = (l, i, j) =>
    get(l, i)?.flag === 'G' &&
    get(l, j)?.flag === 'G' &&
    ![...by.get(l).values()].some((r) => ['SC', 'VSC', 'RED', 'Y'].includes(r.flag));
  const order = (l) => [...by.get(l).values()].sort((a, b) => a.elapsed - b.elapsed);
  const pair = (l, x, y) =>
    Math.abs(order(l).findIndex((r) => r.car === x) - order(l).findIndex((r) => r.car === y)) === 1;
  // Assign illustrative colours consistently to drivers across a sequence.
  const colours = new Map();
  const palette = ['sf26', 'w17', 'mcl40'];
  const orderedDrivers = [
    ...new Set(
      order(laps.at(-1))
        .map((r) => r.car)
        .concat([...drivers])
    ),
  ];
  orderedDrivers.forEach((name, i) => colours.set(name, palette[i % 3]));
  const shared = (i, j) => {
    let a = colours.get(i),
      b = colours.get(j);
    if (a === b) b = palette[(palette.indexOf(a) + 1) % 3];
    return {
      names: [i, j],
      skins: [a, b],
      customNames: true,
      source: 'scan',
      numberSource: 'crossings',
    };
  };
  for (const l of laps) {
    if (!by.has(l - 1)) continue;
    const sorted = order(l - 1);
    for (let k = 1; k < sorted.length; k++) {
      const a = sorted[k].car,
        b = sorted[k - 1].car,
        lo = gap(l - 1, a, b);
      if (!clean(l - 1, a, b) || !clean(l, a, b) || lo >= 0 || lo < -9900) continue;
      const x = get(l, a),
        y = get(l, b);
      if (x.pit !== y.pit) {
        // If the same pair has an explicit pass record inside the window,
        // timing alone cannot attribute their change of order to pit strategy.
        if (x.pass === b || y.pass === a) continue;
        for (let m = l + 1; m <= l + 6; m++) {
          if (!clean(m, a, b)) break;
          const u = get(m, a),
            v = get(m, b);
          if (u.pass === b || v.pass === a) break;
          if (!u.pit && !v.pit) {
            // A separate unexplained change before the second stop is also
            // evidence against attributing the entire swap to stop order.
            if (gap(m - 1, a, b) * gap(m, a, b) <= 0) break;
            continue;
          }
          if (u.pit === x.pit || v.pit === y.pit || !pair(m, a, b)) break;
          const hi = gap(m, a, b);
          if (hi <= 0 || hi > 9999) break;
          // Keep driver order even when the leader pits first. Only the
          // independent pit-loss field can explain part of a measured swing.
          const visits = [x.pit ? x : u, y.pit ? y : v];
          const [costA, costB] = visits.map((r) => r.loss);
          const clocks = visits.some((r) => r.stopMs != null || r.pitMs != null)
            ? {
                stops: visits.map((r) => ({
                  box: r.stopMs ?? null,
                  lane: r.pitMs ?? null,
                  before: '',
                  after: '',
                  source: r.stopSource || '',
                })),
              }
            : {};
          const known = costA !== null && costB !== null;
          const pitAdv = known ? costB - costA : 0;
          out.push(
            preset(x.pit ? 'under' : 'over', {
              ...shared(a, b),
              ...clocks,
              lap: l,
              stint: m - l,
              deficit: -lo,
              gain: hi - lo - pitAdv,
              pitAdv,
              lossKnown: known,
              observed: hi,
              confirmed: false,
              rawFirst: gap(l, a, b),
            })
          );
          break;
        }
      } else if (!x.pit && !y.pit && gap(l, a, b) > 0 && pair(l, a, b)) {
        let confirmed = x.pass === b && y.pass !== a;
        out.push({
          ...preset('pass', {
            ...shared(a, b),
            lap: l,
            deficit: -lo,
            observed: gap(l, a, b),
            confirmed,
          }),
          kind: confirmed ? 'pass' : 'review',
        });
      }
    }
  }
  const last = laps.at(-1),
    fin = order(last);
  if (
    complete &&
    fin.length === drivers.size &&
    fin.length >= 2 &&
    clean(last, fin[0].car, fin[1].car)
  ) {
    let diff = fin[1].elapsed - fin[0].elapsed;
    if (diff <= 1000)
      out.push(
        preset('finish', { ...shared(fin[0].car, fin[1].car), lap: last, gap: diff, confirmed: true })
      );
  }
  return out.sort((a, b) => a.lap - b.lap);
}

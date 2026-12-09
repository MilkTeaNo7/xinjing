/* 心镜 · 计分与结果生成 */
(function (root) {
  'use strict';

  const D = root.PsyData || (typeof require === 'function' ? require('./data.js') : null);

  function assertAnswers(answers, expected) {
    if (!Array.isArray(answers)) throw new Error('答案格式不正确');
    if (answers.length !== expected) throw new Error(`需要 ${expected} 道题的答案，当前为 ${answers.length} 道`);
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function pct(part, whole) {
    return Math.round((part / whole) * 100);
  }

  function unique(list) {
    return Array.from(new Set(list));
  }

  function traitLevel(score) {
    if (score >= 67) return 'high';
    if (score <= 33) return 'low';
    return 'mid';
  }

  // 结果标题按严重程度着色：0 平稳、1 轻度、2 中度、3 较重、4 重度。
  // 量表分级本身就带颜色，这里只做颜色到等级的换算，避免每个量表各写一套阈值。
  const SEVERITY_BY_COLOR = {
    '#8be3b0': 0,
    '#e7d574': 1,
    '#ffbd7a': 2,
    '#f0a1a5': 3,
    '#f07a84': 4
  };

  function severityOf(color) {
    return Object.prototype.hasOwnProperty.call(SEVERITY_BY_COLOR, color)
      ? SEVERITY_BY_COLOR[color]
      : 0;
  }

  function scoreMbti(answers) {
    const test = D.tests.find((t) => t.id === 'mbti');
    assertAnswers(answers, test.count);

    const counts = { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 };
    test.questions.forEach((question, index) => {
      const value = answers[index];
      if (!Object.prototype.hasOwnProperty.call(counts, value)) {
        throw new Error(`MBTI 第 ${index + 1} 题的答案无效`);
      }
      counts[value] += 1;
    });

    const pairs = [
      ['EI', 'E', 'I'],
      ['SN', 'S', 'N'],
      ['TF', 'T', 'F'],
      ['JP', 'J', 'P']
    ];

    const dimensions = pairs.map(([dimKey, leftLetter, rightLetter]) => {
      const meta = D.mbtiDimensions[dimKey];
      const leftCount = counts[leftLetter];
      const rightCount = counts[rightLetter];
      const leftPct = pct(leftCount, leftCount + rightCount);
      const chosen = leftCount > rightCount ? leftLetter : rightLetter;
      return {
        key: dimKey,
        label: meta.label,
        left: {
          letter: leftLetter,
          name: meta.left.name,
          pct: leftPct,
          count: leftCount
        },
        right: {
          letter: rightLetter,
          name: meta.right.name,
          pct: 100 - leftPct,
          count: rightCount
        },
        chosen,
        chosenName: chosen === leftLetter ? meta.left.name : meta.right.name,
        note: meta.notes[chosen]
      };
    });

    const code = dimensions.map((d) => d.chosen).join('');
    const type = D.mbtiTypes[code];
    if (!type) throw new Error(`未知 MBTI 类型：${code}`);
    const family = D.mbtiFamilies[type.family];

    return {
      testId: 'mbti',
      tone: 'ink',
      label: `MBTI 人格倾向 · ${family.name}`,
      displayValue: code,
      displayUnit: '',
      displayCaption: family.name,
      headline: type.nickname,
      tagline: type.tagline,
      summary: type.summary,
      chart: { type: 'paired', dimensions },
      dimensions,
      dimsTitle: '你的四个维度',
      blocks: [
        {
          type: 'prose',
          eyebrow: 'PORTRAIT',
          title: '你的核心画像',
          body: type.portrait
        },
        {
          type: 'duo',
          title: '当这些倾向进入日常',
          items: [
            { label: '在关系里', body: type.relationship },
            { label: '在工作里', body: type.work }
          ]
        },
        {
          type: 'tags',
          eyebrow: 'STRENGTHS',
          title: '你可能很擅长',
          items: type.strengths
        },
        {
          type: 'list',
          eyebrow: 'BLIND SPOTS',
          title: '也值得被看见的部分',
          items: type.blindspots
        },
        {
          type: 'tips',
          eyebrow: 'A SMALL REMINDER',
          title: '给现在的你',
          items: [
            type.tip,
            '把最有共鸣的两三句记下来，观察它们在接下来一周里如何出现。被看见的模式，才有机会被重新选择。',
            '如果某一条完全不认同，也没关系。把它当作一次对话的开头，而不是关于你的结论。'
          ]
        }
      ],
      note: test.note,
      code,
      family: type.family
    };
  }

  function scoreBigFive(answers) {
    const test = D.tests.find((t) => t.id === 'bigfive');
    assertAnswers(answers, test.count);

    const sums = { O: 0, C: 0, E: 0, A: 0, N: 0 };
    const ranges = { O: [0, 0], C: [0, 0], E: [0, 0], A: [0, 0], N: [0, 0] };

    test.questions.forEach((question, index) => {
      const value = Number(answers[index]);
      if (!Number.isInteger(value) || value < 1 || value > 5) {
        throw new Error(`大五人格第 ${index + 1} 题的答案无效`);
      }
      const normalised = question.reverse ? 6 - value : value;
      sums[question.key] += normalised;
      ranges[question.key][0] += 1;
      ranges[question.key][1] += 5;
    });

    const keys = ['O', 'C', 'E', 'A', 'N'];
    const dimensions = keys.map((key) => {
      const trait = D.bigFiveTraits[key];
      const min = ranges[key][0];
      const max = ranges[key][1];
      const score = clamp(Math.round(((sums[key] - min) / (max - min)) * 100), 0, 100);
      return {
        key,
        name: trait.name,
        short: trait.key,
        keyword: trait.unit,
        pct: score,
        level: traitLevel(score),
        desc: trait[traitLevel(score)],
        strength: trait.strength,
        watch: trait.watch,
        color: trait.color
      };
    });

    const ranked = [...dimensions].sort((a, b) => b.pct - a.pct || keys.indexOf(a.key) - keys.indexOf(b.key));
    const top = ranked[0];
    const second = ranked[1];
    const third = ranked[2];
    const title = D.bigFiveTitles[top.key];

    const relationship = (() => {
      const a = dimensions.find((d) => d.key === 'A');
      const e = dimensions.find((d) => d.key === 'E');
      const aText = a.level === 'high'
        ? '你愿意先理解对方的立场，也很少把分歧直接变成对立。'
        : a.level === 'low'
          ? '你更在意真实和直接，不愿意为了表面和谐而绕太多弯。'
          : '你会在体谅别人和守住立场之间，寻找一个能长期成立的平衡。';
      const eText = e.level === 'high'
        ? '关系里你通常更主动，也更容易把情绪说出来。'
        : e.level === 'low'
          ? '你偏慢热，需要时间才会真正打开自己。'
          : '你的社交能量取决于对象和场合，既能靠近，也需要留白。';
      return `${aText}${eText}`;
    })();

    const work = (() => {
      const c = dimensions.find((d) => d.key === 'C');
      const o = dimensions.find((d) => d.key === 'O');
      const cText = c.level === 'high'
        ? '你适合把目标拆成步骤、能持续积累专业度的环境。'
        : c.level === 'low'
          ? '你更适合有外部结构、节奏清晰、能及时看到反馈的工作。'
          : '你既能在需要时自律，也需要一定的弹性，不喜欢被过度管控。';
      const oText = o.level === 'high'
        ? '新鲜感和探索空间，是你保持投入的重要燃料。'
        : o.level === 'low'
          ? '清晰、稳定、可预期的流程，会让你发挥得更稳。'
          : '你愿意尝试新方法，但也需要一条可回头的路。';
      return `${cText}${oText}`;
    })();

    const tips = [];
    if (dimensions.find((d) => d.key === 'N').level === 'high') {
      tips.push('当担忧出现时，先把它写成一个具体句子，再问：「此刻我能处理的部分是什么？」');
    }
    if (dimensions.find((d) => d.key === 'C').level === 'low') {
      tips.push('别依赖意志力。把重要的事拆到「十分钟能开始」的大小，先让身体动起来。');
    }
    if (dimensions.find((d) => d.key === 'A').level === 'high') {
      tips.push('体谅别人不等于放弃自己。下一次想答应时，先给自己十分钟再回复。');
    }
    if (dimensions.find((d) => d.key === 'E').level === 'low') {
      tips.push('把社交当成有预算的事：提前留出恢复时间，比勉强撑到最后更体面。');
    }
    if (top.key === 'O' && second.key === 'C') {
      tips.push('你的好奇心和完成力可以互相成全：给每个新点子配一个小交付日期。');
    }
    if (tips.length < 3) {
      tips.push(`你的${second.name}也不低。做重要选择时，同时照顾「${top.keyword}」和「${second.keyword}」两种需要。`);
    }
    if (tips.length < 3) {
      tips.push('这份画像描述的是倾向，不是能力上限。你仍然可以在需要的时候，练习另一种反应。');
    }

    return {
      testId: 'bigfive',
      tone: 'lilac',
      label: '大五人格 · 五维画像',
      displayValue: String(top.pct),
      displayUnit: '%',
      displayCaption: `${top.name}最高`,
      headline: title.title,
      tagline: title.tagline,
      summary: `${top.name}是你最突出的维度（${top.pct}%）。${top.desc} ${second.name}（${second.pct}%）为你的轮廓补上了另一层：${second.desc}`,
      chart: {
        type: 'radar',
        axes: dimensions.map((d) => ({ key: d.key, label: d.name, short: d.short, pct: d.pct, color: d.color })),
        max: 100
      },
      dimensions,
      dimsTitle: '你的五维光谱',
      blocks: [
        {
          type: 'prose',
          eyebrow: 'PORTRAIT',
          title: '你的核心画像',
          body: `你身上最亮的部分是「${top.name}」，它让你的很多选择看起来有迹可循。${top.desc} 与此同时，${second.name}也参与塑造了你。${second.desc} 这些倾向并不矛盾，它们是你面对不同情境时调用的不同面向。`
        },
        {
          type: 'duo',
          title: '当这些倾向进入日常',
          items: [
            { label: '在关系里', body: relationship },
            { label: '在工作里', body: work }
          ]
        },
        {
          type: 'tags',
          eyebrow: 'STRENGTHS',
          title: '你可能很擅长',
          items: unique(ranked.slice(0, 3).map((d) => d.strength))
        },
        {
          type: 'list',
          eyebrow: 'WATCH OUT',
          title: '需要留心的部分',
          items: unique(ranked.slice(0, 3).map((d) => d.watch))
        },
        {
          type: 'tips',
          eyebrow: 'TRY THIS',
          title: '给现在的你',
          items: tips.slice(0, 3)
        }
      ],
      note: test.note
    };
  }

  const STRESS_BANDS = [
    {
      key: 'calm', min: 0, max: 8,
      title: '还算稳，但别忘了保养',
      tagline: '你现在的状态，整体在可恢复的范围内。',
      description: '你的身心负荷不算高，已经有一些属于自己的恢复空间。稳定不是理所当然的，它来自你日常里那些看似微小的选择：好好睡觉、允许自己慢一点、在耗尽前停下来。',
      color: '#8be3b0'
    },
    {
      key: 'mild', min: 9, max: 16,
      title: '有一点紧，值得停一停',
      tagline: '身体已经在轻轻提醒你，别等到它大声说话。',
      description: '你正处在「还能撑住，但不太轻松」的区间。压力还没有完全占据你的生活，但恢复的空间正在被挤压。这个阶段最适合做的是提前减负，而不是继续证明自己还能扛。',
      color: '#e7d574'
    },
    {
      key: 'high', min: 17, max: 25,
      title: '你已经撑了一阵子',
      tagline: '这不是你不够坚强，是负荷已经超过了恢复的速度。',
      description: '你的身心正在持续发出信号：情绪更容易波动，注意力变散，身体也可能开始抗议。现在需要的不是再咬牙一下，而是认真地减少一部分输入，把恢复重新放回优先级。',
      color: '#ffbd7a'
    },
    {
      key: 'overload', min: 26, max: 36,
      title: '先别硬扛，把重量放下来一点',
      tagline: '你已经消耗了太多，允许自己先被照顾。',
      description: '这份自检显示，你的压力负荷已经很高，而且恢复资源可能不足以抵消它。请把「休息」和「求助」当成正经的安排，而不是完成所有事情之后的奖励。你不必一个人处理全部。',
      color: '#f0a1a5'
    }
  ];

  function stressBand(score) {
    return STRESS_BANDS.find((band) => score >= band.min && score <= band.max) || STRESS_BANDS[STRESS_BANDS.length - 1];
  }

  function scoreStress(answers) {
    const test = D.tests.find((t) => t.id === 'stress');
    assertAnswers(answers, test.count);

    const groups = { load: [], emotion: [], body: [], recovery: [] };
    test.questions.forEach((question, index) => {
      const value = Number(answers[index]);
      if (!Number.isInteger(value) || value < 0 || value > 3) {
        throw new Error(`压力自检第 ${index + 1} 题的答案无效`);
      }
      groups[question.key].push({ value, positive: !!question.positive, text: question.text });
    });

    const burdenOf = (item) => (item.positive ? 3 - item.value : item.value);
    const loadBurden = groups.load.reduce((sum, item) => sum + burdenOf(item), 0);
    const emotionBurden = groups.emotion.reduce((sum, item) => sum + burdenOf(item), 0);
    const bodyBurden = groups.body.reduce((sum, item) => sum + burdenOf(item), 0);
    const recoveryRaw = groups.recovery.reduce((sum, item) => sum + item.value, 0);

    const emotionScore = loadBurden + emotionBurden;
    const emotionPct = pct(emotionScore, 15);
    const bodyPct = pct(bodyBurden, 9);
    const recoveryPct = pct(recoveryRaw, 12);
    const total = emotionScore + bodyBurden + (12 - recoveryRaw);
    const band = stressBand(total);

    const dimensions = [
      {
        key: 'emotion',
        name: '情绪负荷',
        pct: emotionPct,
        note: emotionPct >= 55
          ? '情绪更容易被点燃，或对原本喜欢的事提不起劲。'
          : emotionPct >= 30
            ? '情绪有起伏，但整体还在你能消化的范围内。'
            : '情绪状态相对平稳，内在的噪音不多。'
      },
      {
        key: 'body',
        name: '身体信号',
        pct: bodyPct,
        note: bodyPct >= 55
          ? '睡眠、肩颈或肠胃已经在用自己的方式提醒你。'
          : bodyPct >= 30
            ? '身体有一些紧绷信号，适合主动安排恢复。'
            : '身体信号不明显，精力恢复得还不错。'
      },
      {
        key: 'recovery',
        name: '恢复资源',
        pct: recoveryPct,
        note: recoveryPct >= 65
          ? '你有能接住自己的方式和关系，这是很重要的缓冲。'
          : recoveryPct >= 40
            ? '恢复资源还有一些，但可能需要更主动地使用。'
            : '恢复资源偏低，休息了也像没休息，需要额外补给自己。'
      }
    ];

    const signs = [];
    if (emotionPct >= 50) signs.push('情绪更容易烦躁、担忧，或对喜欢的事失去兴趣');
    if (bodyPct >= 45) signs.push('睡眠变浅、身体紧绷，疲劳感不容易消退');
    if (recoveryPct <= 50) signs.push('恢复资源不足：停下来也很难真正放松');
    if (total >= 17) signs.push('注意力与掌控感下降，日常小事变得更费力');
    if (signs.length < 2) {
      signs.push('偶尔紧绷，但整体还保有调节和恢复的空间');
    }
    if (signs.length < 2) {
      signs.push('压力尚未明显侵占生活，适合继续保持现有的恢复习惯');
    }

    const tips = [];
    if (bodyPct >= 45) {
      tips.push('把睡眠当成优先级，而不是剩余时间。今晚试着提前 30 分钟放下屏幕，让身体先安静下来。');
    }
    if (emotionPct >= 50) {
      tips.push('给情绪一个出口：写下此刻最强烈的三句话，或找一个不急着给建议的人聊十分钟。');
    }
    if (recoveryPct <= 50) {
      tips.push('列三个十分钟内就能完成、且真的让你舒服的小事，今天先做其中一个。');
    }
    if (emotionScore >= 8) {
      tips.push('把待办分成「今天必须」「可以延后」「本来就不该由我承担」三栏，先删掉最后一栏里的一项。');
    }
    if (total >= 17) {
      tips.push('如果你已经持续两周以上睡不好、情绪低落或明显影响生活，请把「寻求专业支持」放进待办，而不是最后一项。');
    }
    if (tips.length < 3) {
      tips.push('给这一周设一个「什么都不产出」的晚上，只做让身体舒服的事，不把它变成新的任务。');
    }

    return {
      testId: 'stress',
      tone: 'coral',
      label: '压力与情绪自检 · 近两周',
      displayValue: String(total),
      displayUnit: '/ 36',
      displayCaption: '当前压力负荷',
      headline: band.title,
      tagline: band.tagline,
      summary: band.description,
      chart: {
        type: 'gauge',
        score: total,
        max: 36,
        bandKey: band.key,
        bandLabel: band.key === 'calm' ? '相对平稳' : band.key === 'mild' ? '轻度紧绷' : band.key === 'high' ? '偏高负荷' : '高负荷',
        color: band.color
      },
      dimensions,
      dimsTitle: '负荷处于哪里',
      blocks: [
        {
          type: 'list',
          eyebrow: 'SIGNALS',
          title: '最近的你，可能正在经历',
          items: signs.slice(0, 3)
        },
        {
          type: 'tips',
          eyebrow: 'SMALL STEPS',
          title: '可以试着先做这几件事',
          items: tips.slice(0, 4)
        },
        {
          type: 'duo',
          title: '给压力一点解释',
          items: [
            {
              label: '负荷不是软弱',
              body: '压力反应是身体在保护你。它说明你已经承受了太多输入，而不是你不够努力或不够坚强。'
            },
            {
              label: '恢复需要主动安排',
              body: '真正的恢复不是「有空再说」，而是像开会一样被放进日程。哪怕每天十分钟，持续也比偶尔彻底放松更有效。'
            }
          ]
        }
      ],
      note: '这不是心理诊断。如果你出现持续两周以上的明显低落、严重失眠、惊恐，或伤害自己的念头，请尽快联系专业心理服务。中国大陆可拨打全国统一心理援助热线 12356（以当地开通情况为准），紧急情况请拨打 120 / 110。',
      bandKey: band.key,
      bandColor: band.color,
      severity: severityOf(band.color)
    };
  }

  function scoreAttachment(answers) {
    const test = D.tests.find((t) => t.id === 'attachment');
    assertAnswers(answers, test.count);

    const sums = { secure: 0, anxious: 0, avoidant: 0, fearful: 0 };
    const counts = { secure: 0, anxious: 0, avoidant: 0, fearful: 0 };
    test.questions.forEach((question, index) => {
      const value = Number(answers[index]);
      if (!Number.isInteger(value) || value < 1 || value > 5) {
        throw new Error(`亲密关系测试第 ${index + 1} 题的答案无效`);
      }
      sums[question.key] += value;
      counts[question.key] += 1;
    });

    const keys = ['secure', 'anxious', 'avoidant', 'fearful'];
    const dimensions = keys.map((key) => {
      const style = D.attachmentStyles[key];
      const min = counts[key];
      const max = counts[key] * 5;
      const score = pct(sums[key] - min, max - min);
      return {
        key,
        name: style.name,
        short: style.short,
        pct: score,
        tagline: style.tagline
      };
    });

    const ranked = [...dimensions].sort((a, b) => b.pct - a.pct || keys.indexOf(a.key) - keys.indexOf(b.key));
    const primary = ranked[0];
    const secondary = ranked[1];
    const style = D.attachmentStyles[primary.key];
    const secondaryStyle = D.attachmentStyles[secondary.key];
    const blended = primary.pct - secondary.pct < 12;

    const noteFor = (item) => {
      if (item.key === primary.key) return '这是你目前最主要的关系模式。';
      if (item.pct >= 60) return '这一倾向也在你身上占有不小的比例。';
      return '这项倾向目前相对不突出。';
    };

    dimensions.forEach((d) => { d.note = noteFor(d); d.highlight = d.key === primary.key; });

    const summary = blended
      ? `${style.summary} 同时，你的${secondaryStyle.name}倾向也很明显（${secondary.pct}%）。这意味着你并不是一个单一模式，而是在不同关系、不同阶段会调用不同的保护方式。`
      : style.summary;

    return {
      testId: 'attachment',
      tone: style.tone,
      label: '亲密关系模式 · 依恋倾向',
      displayValue: style.name,
      displayUnit: '',
      displayCaption: blended ? `与${secondaryStyle.name}并存` : '主要关系模式',
      headline: style.headline,
      tagline: blended
        ? `你的${style.name}与${secondaryStyle.name}倾向同时存在，关系里的拉扯会比单一模式更复杂。`
        : style.tagline,
      summary,
      chart: {
        type: 'bars',
        items: dimensions.map((d) => ({
          key: d.key,
          label: d.short,
          name: d.name,
          pct: d.pct,
          highlight: d.highlight
        })),
        max: 100
      },
      dimensions,
      dimsTitle: '四种关系倾向',
      blocks: [
        {
          type: 'prose',
          eyebrow: 'PORTRAIT',
          title: '你的关系底色',
          body: style.portrait
        },
        {
          type: 'tags',
          eyebrow: 'STRENGTHS',
          title: '你的关系优势',
          items: style.strengths
        },
        {
          type: 'list',
          eyebrow: 'YOU NEED',
          title: '你真正需要的关系',
          items: style.needs
        },
        {
          type: 'list',
          eyebrow: 'WATCH OUT',
          title: '也可能卡住你的地方',
          items: style.challenges
        },
        {
          type: 'tips',
          eyebrow: 'TRY THIS',
          title: '可以练习的三件小事',
          items: style.tips
        }
      ],
      note: `${test.note} 依恋倾向不是固定的人格标签，它会随着关系经验和自我觉察而改变。`,
      primary: primary.key,
      secondary: secondary.key,
      blended
    };
  }

  function scoreCareer(answers) {
    const test = D.tests.find((t) => t.id === 'career');
    assertAnswers(answers, test.count);

    const sums = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
    const counts = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
    test.questions.forEach((question, index) => {
      const value = Number(answers[index]);
      if (!Number.isInteger(value) || value < 1 || value > 5) {
        throw new Error(`职业兴趣测试第 ${index + 1} 题的答案无效`);
      }
      sums[question.key] += value;
      counts[question.key] += 1;
    });

    const keys = ['R', 'I', 'A', 'S', 'E', 'C'];
    const dimensions = keys.map((key) => {
      const item = D.riasec[key];
      const max = counts[key] * 5;
      const score = pct(sums[key] - counts[key], max - counts[key]);
      return {
        key,
        code: item.code,
        name: item.name,
        en: item.en,
        verb: item.verb,
        pct: score,
        desc: item.description,
        workStyle: item.workStyle,
        roles: item.roles,
        strengths: item.strengths,
        watch: item.watch
      };
    });

    const ranked = [...dimensions].sort((a, b) => b.pct - a.pct || keys.indexOf(a.key) - keys.indexOf(b.key));
    const top = ranked.slice(0, 3);
    const code = top.map((d) => d.code).join('');
    const top1 = top[0];
    const top2 = top[1];
    const top3 = top[2];
    const headline = D.riasec[top1.key].title;
    const tagline = `你被「${top1.verb}」吸引，也在意「${top2.verb}」${top3 ? `，同时希望保留「${top3.verb}」的空间` : ''}。`;
    const summary = `你的霍兰德兴趣代码是 ${code}。这张地图不是判决书，它只说明：当工作同时满足这几件事时，你更可能感到投入、有劲、愿意多走一步。`;

    const composite = `你被「${top1.verb}」吸引，也在意「${top2.verb}」${top3 ? `，同时希望保留「${top3.verb}」的空间` : ''}。${top1.desc} ${top2.desc} 当这两三种力量同时存在，你往往更适合复合型的工作，而不是只做一件高度重复的事。`;

    const tips = [
      '选一个低成本的小实验：用一周时间，为最吸引你的方向做一个小项目、旁听一门课，或找一位从业者聊半小时。'
    ];
    if (top.some((d) => d.key === 'S' || d.key === 'E')) {
      tips.push('留意那些让你「和人一起把事情推动起来」的时刻。它们可能比职位名称更能说明你适合什么。');
    }
    if (top.some((d) => d.key === 'A' || d.key === 'I')) {
      tips.push('给自己保留一个不需要产出、也不被评价的创作或研究空间，它常常是你恢复能量的地方。');
    }
    if (top.some((d) => d.key === 'C' || d.key === 'R')) {
      tips.push('别急着追求「看起来有趣」的岗位。能看见具体成果、掌握一门扎实手艺，可能更让你安心。');
    }

    const environments = unique(top.map((d) => d.workStyle));

    return {
      testId: 'career',
      tone: 'butter',
      label: '职业兴趣光谱 · RIASEC',
      displayValue: code,
      displayUnit: '',
      displayCaption: '霍兰德兴趣代码',
      headline,
      tagline,
      summary,
      chart: {
        type: 'radar',
        shape: 'hex',
        axes: dimensions.map((d) => ({ key: d.key, label: d.name, short: d.code, pct: d.pct })),
        max: 100
      },
      dimensions,
      dimsTitle: '你的六维兴趣光谱',
      blocks: [
        {
          type: 'prose',
          eyebrow: 'YOUR MIX',
          title: '你的兴趣组合',
          body: composite
        },
        {
          type: 'roles',
          eyebrow: 'DIRECTIONS',
          title: '可以探索的方向',
          intro: '这些只是起点，不是必须抵达的终点。',
          items: top.map((d) => ({
            code: d.code,
            name: d.name,
            pct: d.pct,
            roles: d.roles.slice(0, 3)
          }))
        },
        {
          type: 'list',
          eyebrow: 'ENVIRONMENT',
          title: '你会被这样的环境吸引',
          items: environments
        },
        {
          type: 'tips',
          eyebrow: 'NEXT STEP',
          title: '把兴趣变成方向之前',
          items: tips
        }
      ],
      note: test.note,
      code,
      topTypes: top.map((d) => d.key)
    };
  }

  const SCL90_BANDS = [
    {
      key: 'low', min: 90, max: 159, color: '#8be3b0',
      title: '最近一周，身心整体还算平稳',
      tagline: '没有太多强烈的症状信号，继续保持现在的恢复节奏。',
      description: '你的总症状分处于较低区间，九个因子也没有明显升高。稳定不是理所当然的，它来自睡眠、关系和日常节奏里那些微小的选择。'
    },
    {
      key: 'mild', min: 160, max: 199, color: '#e7d574',
      title: '身体和情绪正在发出一些信号',
      tagline: '这些困扰值得被认真看见，而不是继续用「还好」带过。',
      description: '你的症状负荷已经超过常见的筛查参考线。它还不一定达到「很严重」的程度，但说明最近一段时间，你的身心承受得比恢复得更多。'
    },
    {
      key: 'moderate', min: 200, max: 249, color: '#ffbd7a',
      title: '症状负荷已经比较明显',
      tagline: '这不是你不够坚强，而是身心已经承受了较多。',
      description: '多个方面的症状可能正在影响你的睡眠、注意力或人际关系。现在需要的不是再咬牙撑一下，而是认真减少一部分输入，并考虑寻求专业支持。'
    },
    {
      key: 'high', min: 250, max: 299, color: '#f0a1a5',
      title: '最近的负荷很重，请把自己放回优先位置',
      tagline: '你已经撑了一阵子，允许自己先被照顾。',
      description: '这份自评显示，症状在较多方面同时升高。请把休息、就医或心理咨询当成正经的安排，而不是完成所有事情之后的奖励。'
    },
    {
      key: 'severe', min: 300, max: 450, color: '#f07a84',
      title: '请优先寻求专业支持，不必一个人扛',
      tagline: '现在的信号已经很强，继续硬撑的代价可能更高。',
      description: '你的总症状分处于很高区间，多个因子可能同时明显升高。请尽快联系精神科、心理治疗师或当地心理援助热线；如果出现伤害自己的念头，请立即求助。'
    }
  ];

  const PHQ9_BANDS = [
    {
      key: 'minimal', min: 0, max: 4, color: '#8be3b0',
      title: '情绪大体平稳', shortTitle: '症状极低',
      tagline: '过去两周，抑郁症状的负荷很低。',
      description: '你几乎没有被这些症状持续困扰。偶尔的低落是正常的，不必因为一两天的心情起伏而担心。'
    },
    {
      key: 'mild', min: 5, max: 9, color: '#e7d574',
      title: '有一些低落的信号', shortTitle: '轻度',
      tagline: '它们还不算重，但值得被早一点接住。',
      description: '你有一些抑郁症状，但还没有达到中度水平。这个阶段最适合主动调整节奏，别等到耗尽才休息。'
    },
    {
      key: 'moderate', min: 10, max: 14, color: '#ffbd7a',
      title: '中度症状，值得认真对待', shortTitle: '中度',
      tagline: '这不是「矫情」，也不该只靠意志力撑过去。',
      description: '你的抑郁症状已经达到中度水平，可能已经影响到日常。建议认真考虑心理咨询或医疗评估，并告诉一个可信任的人你最近的状态。'
    },
    {
      key: 'moderatelySevere', min: 15, max: 19, color: '#f0a1a5',
      title: '中重度症状，建议尽快寻求专业帮助', shortTitle: '中重度',
      tagline: '你需要的不只是休息，而是有人和你一起处理。',
      description: '症状负荷比较重，已经值得尽快寻求专业帮助。这不是意志力的问题，也不需要一个人扛。'
    },
    {
      key: 'severe', min: 20, max: 27, color: '#f07a84',
      title: '重度症状，请优先联系专业支持', shortTitle: '重度',
      tagline: '请把安全和支持放在今天的第一位。',
      description: '你的抑郁症状负荷很重。请尽快联系精神科、心理治疗师或心理援助热线；如果出现伤害自己的念头，请立即求助。'
    }
  ];

  const PDQ4_CLUSTER_COLORS = {
    A: '#88d9e4',
    B: '#f0a1a5',
    C: '#b8a4f5',
    EXTRA: '#e7d574'
  };

  function scl90Band(score) {
    return SCL90_BANDS.find((band) => score >= band.min && score <= band.max) || SCL90_BANDS[SCL90_BANDS.length - 1];
  }


  const GAD7_BANDS = [
    {
      key: 'minimal', min: 0, max: 4, color: '#8be3b0',
      title: '焦虑症状极轻', shortTitle: '极轻',
      tagline: '过去两周，焦虑的负荷很低。',
      description: '你很少被这些焦虑症状持续困扰。偶尔的紧张是正常的，它有时还能帮我们保持警觉。'
    },
    {
      key: 'mild', min: 5, max: 9, color: '#e7d574',
      title: '轻度焦虑症状', shortTitle: '轻度',
      tagline: '担忧开始变多，但还在可以调整的范围。',
      description: '你有一些焦虑症状，尚未达到中度。这个阶段适合主动调整节奏，并观察是什么在持续消耗你。'
    },
    {
      key: 'moderate', min: 10, max: 14, color: '#ffbd7a',
      title: '中度焦虑症状', shortTitle: '中度',
      tagline: '已经达到常用切分点，值得认真对待。',
      description: '你的总分达到常用切分点（≥10），提示焦虑症状可能已影响生活。建议进一步评估，并告诉一个可信任的人你最近的状态。'
    },
    {
      key: 'severe', min: 15, max: 21, color: '#f0a1a5',
      title: '重度焦虑症状', shortTitle: '重度',
      tagline: '请让专业支持早点介入。',
      description: '焦虑症状负荷较重，可能明显影响工作、睡眠与人际。请尽快联系精神科或心理治疗师，不必独自撑着。'
    }
  ];

  function gad7Band(score) {
    return GAD7_BANDS.find((band) => score >= band.min && score <= band.max) || GAD7_BANDS[GAD7_BANDS.length - 1];
  }

  function phq9Band(score) {
    return PHQ9_BANDS.find((band) => score >= band.min && score <= band.max) || PHQ9_BANDS[PHQ9_BANDS.length - 1];
  }

  function scoreScl90(answers) {
    const test = D.tests.find((t) => t.id === 'scl90');
    assertAnswers(answers, test.count);

    const scores = answers.map((answer, index) => {
      const value = Number(answer);
      if (!Number.isInteger(value) || value < 1 || value > 5) {
        throw new Error(`SCL-90 第 ${index + 1} 题的答案无效`);
      }
      return value;
    });

    const total = scores.reduce((sum, value) => sum + value, 0);
    const overall = total / scores.length;
    const positiveCount = scores.filter((value) => value >= 2).length;

    const dimensions = D.scl90Factors.map((factor) => {
      const factorTotal = factor.items.reduce((sum, itemNo) => sum + scores[itemNo - 1], 0);
      const mean = factorTotal / factor.items.length;
      const pct = Math.round(((mean - 1) / 4) * 100);
      return {
        key: factor.key,
        name: factor.short,
        short: factor.short,
        fullName: factor.name,
        mean,
        sum: factorTotal,
        pct,
        labelText: `${factor.short} ${mean.toFixed(2)}`,
        valueText: mean.toFixed(2),
        norm: factor.norm,
        desc: factor.desc,
        high: factor.high,
        note: `${factor.desc}${factor.norm ? ` 成人参考均值 ${factor.norm.toFixed(2)}。` : ' 这 7 项通常作为附加条目，不单独计入九个因子。'}`,
        highlight: mean >= 2
      };
    });

    const ranked = [...dimensions].sort((a, b) => b.mean - a.mean || b.sum - a.sum);
    // SCL-90 的阳性界值是因子均分 ≥ 2，达到界值就要算「已升高」，不能只取 > 2。
    const elevated = ranked.filter((dimension) => dimension.mean >= 2);
    const top = ranked.slice(0, 3);
    const band = scl90Band(total);
    const screening = total > 160 || positiveCount > 43 || elevated.length > 0;
    const safety = scores[14] >= 2;

    let headline = band.title;
    let tagline = band.tagline;
    if (band.key === 'low' && elevated.length) {
      headline = '整体负荷不高，但有个别信号更突出';
      tagline = '九个因子里，有个别维度已经接近或达到中等程度，值得单独看一看。';
    }

    const summary = `总分 ${total} / 450，总均分 ${overall.toFixed(2)}；${positiveCount} 个条目被标记为「有症状」。${
      elevated.length
        ? `达到 2 分阳性界值的是：${elevated.slice(0, 3).map((dimension) => dimension.short).join('、')}${elevated.length > 3 ? ' 等' : ''}。`
        : '九个因子的均分都没有达到 2 分。'
    }${screening ? ' 按常用筛查参考，这份结果提示你近期可能需要更多支持。' : ' 这不代表可以忽略那些让你不舒服的小信号。'}`;

    const signalItems = elevated.length
      ? elevated.slice(0, 3).map((dimension) => `${dimension.name}（均分 ${dimension.mean.toFixed(2)}）：${dimension.high}`)
      : [
        '九个因子均分都低于 2 分，没有单一维度达到「中等」程度。',
        `相对更接近你的是${top[0].name}（${top[0].mean.toFixed(2)}），仍属轻度范围。`,
        '如果你主观上仍觉得难受，请以你的感受为准，而不是只看分数。'
      ];

    const tips = [];
    if (safety) {
      tips.push('你在「想结束自己的生命」这一题上选择了「很轻」及以上。如果此刻有伤害自己的念头，请立即告诉身边的人，或拨打 12356 / 120 / 110。');
    }
    tips.push('先把睡眠和进食放回日程：固定起床时间、减少睡前屏幕，比强迫自己「立刻振作」更实际。');
    tips.push('选一个不急着给建议的人，说出最近最消耗你的那件事。被听见本身就能降低一部分负荷。');
    if (screening) {
      tips.push('如果这些症状持续两周以上，或已经影响工作、学习与关系，请把「预约心理咨询或精神科评估」放进待办。');
    } else {
      tips.push('继续保持现在有效的恢复习惯，同时留意那些偶尔出现、但反复回来的信号。');
    }

    return {
      testId: 'scl90',
      tone: 'sky',
      label: 'SCL-90 症状自评 · 近一周',
      displayValue: String(total),
      displayUnit: '/ 450',
      displayCaption: '总症状分',
      headline,
      tagline,
      summary,
      chart: {
        // 症状筛查要直接回答「离 2 分界值有多远」：横向条形、真实刻度、可排序，
        // 比雷达图更不容易被「都靠近圆心」的面积感稀释。
        type: 'ranking',
        min: 1,
        max: 5,
        reference: 2,
        items: ranked.map((dimension) => ({
          key: dimension.key,
          // 因子名用完整名称，避免「强迫」「精神症状」这类简称在筛查结果里被误读成更轻的东西。
          label: dimension.fullName,
          additional: dimension.key === 'OTH',
          value: dimension.mean,
          display: dimension.mean.toFixed(2),
          over: dimension.mean >= 2
        }))
      },
      dimensions,
      dimsTitle: '九个因子与附加条目',
      blocks: [
        {
          type: 'prose',
          eyebrow: 'WHAT THIS SCORE MEANS',
          title: '这份分数在说什么',
          body: `这份量表看的是最近一周的症状强度，而不是你的性格或价值。你的总分是 ${total}，总均分 ${overall.toFixed(2)}，${positiveCount} 个条目被标记为「有症状」。${
            band.description
          } 分数会随着生活事件、睡眠和压力起落，它更像一张「最近天气图」，不是关于你的定论。`
        },
        {
          type: 'list',
          eyebrow: 'SIGNALS',
          title: elevated.length ? '这段时间更明显的信号' : '相对平稳的部分',
          items: signalItems
        },
        {
          type: 'duo',
          title: '可以怎样理解它',
          items: [
            {
              label: '它可能说明什么',
              body: '你最近确实承受了较多，身体和情绪在用症状提醒你：恢复的速度跟不上消耗的速度。这不等于你「有问题」，而是需要调整和支持。'
            },
            {
              label: '它不代表什么',
              body: 'SCL-90 不是诊断工具，分数高也不等于某种精神疾病。它只描述最近一周的主观感受，不能定义你是谁。'
            }
          ]
        },
        {
          type: 'tips',
          eyebrow: 'SMALL STEPS',
          title: '可以试着先做这几件事',
          items: tips.slice(0, 4)
        }
      ],
      note: `${safety ? '你在第 15 题「想结束自己的生命」上报告了「很轻」及以上的困扰。如果此刻有伤害自己的念头，请先联系一个可信任的人，或拨打 12356 / 120 / 110。' : ''}${test.note} 中国大陆可拨打全国统一心理援助热线 12356（以当地开通情况为准），紧急情况请拨打 120 / 110。`,
      bandKey: band.key,
      bandColor: band.color,
      severity: severityOf(band.color),
      screening,
      safety,
      topFactors: elevated.map((dimension) => dimension.key)
    };
  }

  function scorePhq9(answers) {
    const test = D.tests.find((t) => t.id === 'phq9');
    assertAnswers(answers, test.count);

    const scores = answers.map((answer, index) => {
      const value = Number(answer);
      if (!Number.isInteger(value) || value < 0 || value > 3) {
        throw new Error(`PHQ-9 第 ${index + 1} 题的答案无效`);
      }
      return value;
    });

    const total = scores.reduce((sum, value) => sum + value, 0);
    const band = phq9Band(total);
    const safety = scores[8] > 0;
    const dimensions = D.phq9Items.map((item, index) => {
      const score = scores[index];
      return {
        key: `Q${index + 1}`,
        name: item.short,
        pct: Math.round((score / 3) * 100),
        valueText: `${score} 分`,
        labelText: `${item.short} ${score} 分`,
        score,
        highlight: score >= 2,
        note: index === 8
          ? score > 0
            ? '出现这类念头时，请立即告诉一个可信任的人，并联系专业支持。'
            : '过去两周没有出现这类念头。'
          : score >= 2
            ? '这一项出现的天数较多。'
            : score === 1
              ? '有几天出现过。'
              : '过去两周几乎没有出现。'
      };
    });
    const ranked = [...dimensions].sort((a, b) => b.score - a.score);

    const tips = [];
    if (safety) {
      tips.push('你在最后一道题上报告了自伤或死亡相关的念头。请先确保自己处于安全的环境，立即联系可信任的人，或拨打 12356 / 120 / 110。');
    }
    if (band.key === 'minimal') {
      tips.push('保持规律的睡眠、进食和运动，不必因为一两天的心情起伏而过度担心。');
      tips.push('记录下让你感觉好一点的时刻，它们是你自己的「恢复资源清单」。');
      tips.push('如果低落持续两周以上或明显影响生活，再做一次评估或寻求专业意见。');
    } else if (band.key === 'mild') {
      tips.push('把一件小而有掌控感的事放进今天：散步十分钟、整理桌面、给朋友发条消息。');
      tips.push('先处理睡眠，再谈效率。连续几天睡不好，会让情绪调节变得更困难。');
      tips.push('告诉一个可信任的人你最近的状态，不必等到「严重」才求助。');
    } else {
      tips.push('把「预约心理咨询或精神科评估」放进本周的待办，而不是等状态更差再说。');
      tips.push('把工作量或社交安排减到一个可承受的水平；现在的目标不是撑住，而是恢复。');
      tips.push('请一位可信任的人陪你一起处理就医、请假或日常事务，不必独自安排全部。');
    }

    return {
      testId: 'phq9',
      tone: 'coral',
      label: 'PHQ-9 抑郁筛查 · 近两周',
      displayValue: String(total),
      displayUnit: '/ 27',
      displayCaption: '抑郁症状总分',
      headline: band.title,
      tagline: band.tagline,
      summary: `总分 ${total} / 27，处于「${band.title}」区间。${band.description}`,
      chart: {
        type: 'gauge',
        score: total,
        max: 27,
        ticks: [0, 5, 10, 15, 20, 27],
        bandKey: band.key,
        bandLabel: band.shortTitle,
        color: band.color,
        scoreLabel: '总分',
        ariaLabel: `PHQ-9 抑郁症状总分 ${total} 分，满分 27 分，${band.title}`
      },
      dimensions,
      dimsTitle: '9 个条目的症状分布',
      blocks: [
        {
          type: 'prose',
          eyebrow: 'WHAT THIS SCORE MEANS',
          title: '这份分数在说什么',
          body: `PHQ-9 看的是过去两周里 9 个抑郁症状出现的天数。你的总分是 ${total} / 27，处于「${band.title}」区间。${band.description} 分数反映的是这段时间的状态，不是对你的性格或人生的判决；它会随着睡眠、压力、季节和生活事件变化。`
        },
        {
          type: 'list',
          eyebrow: 'SIGNALS',
          title: ranked[0].score ? '最需要被看见的几项' : '这段时间相对平稳',
          items: ranked[0].score
            ? ranked.filter((item) => item.score > 0).slice(0, 3).map((item) => `${item.name}：${item.note}`)
            : ['9 个条目都显示这些情况几乎没有出现。', '如果你仍然觉得低落，请相信自己的感受，而不是只看分数。', '保持睡眠、进食和与人连接，是成本最低的预防。']
        },
        {
          type: 'duo',
          title: '关于这份结果',
          items: [
            {
              label: '它会变化',
              body: 'PHQ-9 测量的是近两周的状态，不是永久标签。一次分数偏高，可能与最近的失眠、生病、失恋或工作压力有关。'
            },
            {
              label: '它需要被放回生活里理解',
              body: '分数只是起点。真正重要的是：这些症状持续多久、影响了什么、你是否还能照顾自己。'
            }
          ]
        },
        {
          type: 'tips',
          eyebrow: 'SMALL STEPS',
          title: band.key === 'minimal' ? '继续保持' : '接下来可以做什么',
          items: tips.slice(0, 4)
        }
      ],
      note: `${safety ? '你在 PHQ-9 第 9 题上报告了自伤或死亡相关的念头。请立即联系可信任的人，或拨打 12356 / 120 / 110；不要独自处理。' : ''}${test.note} 中国大陆可拨打全国统一心理援助热线 12356（以当地开通情况为准），紧急情况请拨打 120 / 110。`,
      bandKey: band.key,
      bandColor: band.color,
      severity: severityOf(band.color),
      safety
    };
  }

  function scorePdq4(answers) {
    const test = D.tests.find((t) => t.id === 'pdq4');
    assertAnswers(answers, test.count);

    const scores = answers.map((answer, index) => {
      const value = Number(answer);
      if (value !== 0 && value !== 1) {
        throw new Error(`PDQ-4+ 第 ${index + 1} 题的答案无效`);
      }
      return value;
    });

    const dimensions = D.pdq4Scales.map((scale) => {
      const count = scale.items.reduce((sum, itemNo) => sum + scores[itemNo - 1], 0);
      const flagged = count >= scale.threshold;
      return {
        key: scale.key,
        code: scale.code,
        name: scale.name,
        short: scale.short,
        cluster: scale.cluster,
        count,
        threshold: scale.threshold,
        flagged,
        pct: clamp(Math.round((count / scale.threshold) * 100), 0, 100),
        valueText: `${count}/${scale.threshold}`,
        labelText: `${scale.short} ${count}/${scale.threshold}`,
        color: PDQ4_CLUSTER_COLORS[scale.cluster] || '#b9ad9d',
        highlight: flagged,
        note: `${scale.desc}${flagged ? ' 本次得分达到筛查参考界值。' : count > 0 ? ' 有个别条目符合，尚未达到界值。' : ' 这一维度暂无明显信号。'}`
      };
    });

    const flagged = dimensions.filter((dimension) => dimension.flagged);
    const ranked = [...dimensions].sort((a, b) => b.count / b.threshold - a.count / a.threshold);
    const top = ranked[0];
    const safety = scores[44] === 1;

    let headline;
    let tagline;
    if (flagged.length === 0) {
      headline = '目前没有维度达到筛查界值';
      tagline = '这次的自评里，没有哪一类模式明显超出参考范围。';
    } else if (flagged.length <= 2) {
      headline = '有一两个维度，值得多看一眼';
      tagline = '有些模式比你以为的更固定，也比一个标签更复杂。';
    } else if (flagged.length <= 4) {
      headline = '多个维度提示值得关注';
      tagline = '这些模式可能一直在影响你的关系、工作或自我感受。';
    } else {
      headline = '不少维度达到界值，建议寻求专业评估';
      tagline = '筛查阳性不是诊断，但它值得被认真对待。';
    }

    const summary = flagged.length
      ? `12 个维度中，有 ${flagged.length} 个达到筛查参考界值：${flagged.map((dimension) => dimension.name).join('、')}。PDQ-4+ 的题目描述偏极端，普通人在压力大或关系动荡时也容易勾选「是」，所以阳性首先是一个「值得继续了解」的提示，而不是诊断。`
      : `12 个维度都没有达到筛查参考界值。相对更接近界值的是${top.name}（${top.count}/${top.threshold}）。这不代表你没有困扰，只说明这些长期模式在这次自评中没有明显突出。`;

    const tips = [];
    if (safety) {
      tips.push('你在「我曾试过伤害自己或自杀」这一题上选择了「是」。如果最近仍有伤害自己的念头，请立即联系可信任的人，或拨打 12356 / 120 / 110。');
    }
    tips.push('把结果当作一份观察清单：选出最让你有共鸣的 1–2 个维度，记录它们在什么情境下出现。');
    tips.push('请一位了解你、也愿意说真话的人看看结果，听听他们眼中的你是否相似；人格模式在关系里最容易显现。');
    tips.push(flagged.length
      ? '如果这些模式长期带来痛苦，或明显影响工作、亲密关系与自我照顾，建议预约精神科或心理治疗评估。'
      : '如果以后某些模式变得更强、更影响生活，可以重新评估，或直接寻求专业意见。');

    return {
      testId: 'pdq4',
      tone: 'ink',
      label: 'PDQ-4+ 人格倾向筛查 · 长期模式',
      displayValue: String(flagged.length),
      displayUnit: '/ 12',
      displayCaption: '维度达到筛查界值',
      headline,
      tagline,
      summary,
      chart: {
        type: 'bars',
        items: dimensions.map((dimension) => ({
          key: dimension.key,
          label: dimension.code,
          name: dimension.short,
          pct: dimension.pct,
          valueText: dimension.valueText,
          highlight: dimension.flagged,
          color: dimension.color
        })),
        max: 100
      },
      dimensions,
      dimsTitle: '12 个维度的筛查得分',
      blocks: [
        {
          type: 'prose',
          eyebrow: 'WHAT THIS SCORE MEANS',
          title: '先把「筛查」和「诊断」分开',
          body: `PDQ-4+ 是依据 DSM-IV 人格障碍诊断标准编制的自陈式筛查工具，不是诊断。它的题目描述偏极端，且中文样本在强迫型、回避型等维度上的阳性率本来就偏高。${flagged.length ? `这次有 ${flagged.length} 个维度达到界值，` : '这次没有维度达到界值，'}它提示的是「这些长期模式值得继续了解」，而不是「你有某种人格障碍」。人格特质也不是非黑即白，它们是一条连续的光谱。`
        },
        {
          type: 'list',
          eyebrow: 'PATTERNS',
          title: flagged.length ? '更接近你的几个维度' : '相对更接近界值的维度',
          items: (flagged.length ? flagged : ranked).slice(0, 3).map((dimension) => `${dimension.name}（${dimension.count}/${dimension.threshold}）：${dimension.note}`)
        },
        {
          type: 'duo',
          title: '这份结果能做什么',
          items: [
            {
              label: '它能帮你',
              body: '把模糊的不适变成可以讨论的语言：你在关系里如何保护自己、在压力下如何反应、哪些模式反复让你付出代价。'
            },
            {
              label: '它不能替你',
              body: '它不能确诊人格障碍，也不能解释你为什么成为现在的你。真正的评估需要专业人士结合成长经历、功能损害与长期观察。'
            }
          ]
        },
        {
          type: 'tips',
          eyebrow: 'NEXT STEP',
          title: '把结果用起来',
          items: tips.slice(0, 4)
        }
      ],
      note: `${safety ? '你在 PDQ-4+ 第 45 题上报告了曾经伤害自己或自杀的经历。如果最近仍有这样的念头，请立即联系可信任的人，或拨打 12356 / 120 / 110。' : ''}${test.note} 中国大陆可拨打全国统一心理援助热线 12356（以当地开通情况为准），紧急情况请拨打 120 / 110。`,
      flaggedCount: flagged.length,
      severity: flagged.length === 0 ? 0 : flagged.length <= 2 ? 1 : flagged.length <= 4 ? 2 : 4,
      safety
    };
  }


  function scoreGad7(answers) {
    const test = D.tests.find((t) => t.id === 'gad7');
    assertAnswers(answers, test.count);

    const scores = answers.map((answer, index) => {
      const value = Number(answer);
      if (!Number.isInteger(value) || value < 0 || value > 3) {
        throw new Error(`GAD-7 第 ${index + 1} 题的答案无效`);
      }
      return value;
    });

    const total = scores.reduce((sum, value) => sum + value, 0);
    const band = gad7Band(total);
    const dimensions = D.gad7Items.map((item, index) => {
      const score = scores[index];
      return {
        key: `Q${index + 1}`,
        name: item.short,
        pct: Math.round((score / 3) * 100),
        valueText: `${score} 分`,
        labelText: `${item.short} ${score} 分`,
        score,
        highlight: score >= 2,
        note: score >= 2
          ? '这一项在一半以上的天数里出现。'
          : score === 1
            ? '有几天出现过。'
            : '过去两周几乎没有出现。'
      };
    });

    const tips = [];
    if (band.key === 'minimal') {
      tips.push('保持规律作息和适度运动；焦虑有时是一个提醒，值得听一听它在说什么。');
      tips.push('把让你放松的方式写下来，它们是你自己的「镇静清单」。');
    } else if (band.key === 'mild') {
      tips.push('试试把担忧写下来，再区分「现在能处理的事」和「暂时无法控制的事」。');
      tips.push('给自己设一个固定的「担忧时间」，其余时间把注意力拉回手头的事。');
      tips.push('连续睡不好、反复疲惫时，先把睡眠当作优先事项处理。');
    } else {
      tips.push('总分达到常用切分点（≥10），建议预约心理咨询或精神科做进一步评估。');
      tips.push('把近两周的睡眠、饮食、工作负荷写下来，就诊时它会很有用。');
      tips.push('告诉一个可信任的人你最近的状态，不必等到「撑不住」才开口。');
    }

    return {
      testId: 'gad7',
      tone: 'sky',
      label: 'GAD-7 焦虑筛查 · 近两周',
      displayValue: String(total),
      displayUnit: '/ 21',
      displayCaption: '焦虑症状总分',
      headline: band.title,
      tagline: band.tagline,
      summary: `总分 ${total} / 21，处于「${band.title}」区间。${band.description}`,
      chart: {
        type: 'gauge',
        score: total,
        max: 21,
        ticks: [0, 5, 10, 15, 21],
        bandKey: band.key,
        bandLabel: band.shortTitle,
        color: band.color,
        scoreLabel: '总分',
        ariaLabel: `GAD-7 焦虑症状总分 ${total} 分，满分 21 分，${band.title}`
      },
      dimensions,
      dimsTitle: '7 个条目的症状分布',
      blocks: [
        {
          type: 'prose',
          eyebrow: 'WHAT THIS SCORE MEANS',
          title: '0–4 / 5–9 / 10–14 / 15–21 分别意味着什么',
          body: `GAD-7 用 7 个条目回顾过去两周，总分 0–21。${band.key === 'moderate' || band.key === 'severe' ? '你的总分已达到 ≥10 的常用切分点，' : '你的总分尚未达到 ≥10 的常用切分点，'}该切分点在 Cochrane 系统评价中汇总敏感性约 0.64、特异性约 0.91。也就是说，它更擅长确认「确实存在明显焦虑」，而不是排除所有焦虑问题。分数受近期压力和睡眠影响，也会随状态变化。`
        },
        {
          type: 'prose',
          eyebrow: 'A NOTE ON ANXIETY',
          title: '焦虑不是敌人',
          body: '焦虑原本是一种保护机制：它让我们提前准备、避开危险。真正需要关注的，是它出现的频率、持续的时间，以及它是否已经开始限制你的生活。GAD-7 量化的正是这件事，而不是给你贴一个「焦虑的人」的标签。'
        },
        {
          type: 'tips',
          eyebrow: 'NEXT STEP',
          title: '接下来可以做的事',
          items: tips
        }
      ],
      note: `${test.note} 中国大陆可拨打全国统一心理援助热线 12356（以当地开通情况为准），紧急情况请拨打 120 / 110。`,
      bandKey: band.key,
      bandColor: band.color,
      severity: severityOf(band.color),
      cutoff: total >= 10
    };
  }

  function scoreMdq(answers) {
    const test = D.tests.find((t) => t.id === 'mdq');
    assertAnswers(answers, test.count);

    const scores = answers.map((answer, index) => {
      const value = Number(answer);
      if (value !== 0 && value !== 1) {
        throw new Error(`MDQ 第 ${index + 1} 题的答案无效`);
      }
      return value;
    });

    const symptomCount = scores.slice(0, 13).reduce((sum, value) => sum + value, 0);
    const sameEpisode = scores[13] === 1;
    const functionalImpact = scores[14] === 1;
    const positive = symptomCount >= 7 && sameEpisode && functionalImpact;

    const dimensions = D.mdqItems.map((item, index) => {
      const score = scores[index];
      const isGate = index >= 13;
      return {
        key: `Q${index + 1}`,
        name: item.short,
        pct: score * 100,
        valueText: score ? '是' : '否',
        labelText: `${item.short} ${score ? '是' : '否'}`,
        score,
        gate: isGate,
        highlight: score === 1,
        note: isGate
          ? score ? '这一判定项为「是」。' : '这一判定项为「否」。'
          : score ? '在这一项上报告了相关表现。' : '这一项没有报告。'
      };
    });

    const endorsed = D.mdqItems.slice(0, 13).filter((item, index) => scores[index] === 1);
    const headline = positive
      ? '达到 MDQ 筛查阳性标准'
      : symptomCount >= 7
        ? '症状条目够多，但判定项未同时满足'
        : '未达到 MDQ 筛查阳性标准';
    const tagline = positive
      ? '这个结果值得被认真对待，下一步是专业评估。'
      : '筛查未阳性不等于「没有问题」，理解它的边界很重要。';
    const summary = positive
      ? `你在 13 个症状条目中报告了 ${symptomCount} 项，且这些表现集中在同一段时间、造成了实际影响，达到 MDQ 常用阳性标准（≥7 项 + 同时性 + 功能损害）。阳性结果较可靠，下一步建议尽快做精神科评估。`
      : `你在 13 个症状条目中报告了 ${symptomCount} 项；同时性判定为「${sameEpisode ? '是' : '否'}」，功能影响判定为「${functionalImpact ? '是' : '否'}」。三项条件未同时满足，因此未达到 MDQ 常用阳性标准。MDQ 敏感性偏低，阴性结果不能排除双相障碍。`;

    const tips = [];
    if (positive) {
      tips.push('尽快预约精神科评估：MDQ 阳性特异性高（约 93%–95%），值得认真跟进。');
      tips.push('把那段时间的时间线写下来：持续多久、睡眠多少、做了哪些平时不会做的事，就诊时很有价值。');
      tips.push('如果正在服用抗抑郁药，或近期有明显冲动行为，请把这些情况如实告诉医生。');
    } else {
      tips.push('如果一生中没有过明显「不一样」的时期，可以按目前的节奏继续观察。');
      tips.push('如果曾经有过类似时期，但这次没有达到界值，请相信自己的观察，把那段经历告诉专业人士。');
      tips.push('家族史中有双相障碍的人，即使本次筛查阴性，也值得在情绪明显变化时尽早评估。');
    }

    return {
      testId: 'mdq',
      tone: 'butter',
      label: 'MDQ 双相谱系筛查 · 一生回顾',
      displayValue: positive ? '筛查阳性' : '未达阳性',
      displayCaption: 'MDQ 筛查判定',
      headline,
      tagline,
      summary,
      chart: {
        type: 'bars',
        items: dimensions.slice(0, 13).map((dimension) => ({
          key: dimension.key,
          label: dimension.name.slice(0, 2),
          name: dimension.name,
          pct: dimension.pct,
          valueText: dimension.valueText,
          highlight: dimension.highlight,
          color: dimension.highlight ? '#e7d574' : '#5c6459'
        })),
        max: 100
      },
      dimensions,
      dimsTitle: '13 个症状条目与 2 个判定项',
      blocks: [
        {
          type: 'prose',
          eyebrow: 'HOW MDQ IS SCORED',
          title: '阳性需要三个条件同时成立',
          body: 'MDQ 包含 13 个躁狂/轻躁狂症状条目，以及「症状是否同时出现」和「是否造成功能影响」两个判定项。常用阳性标准是：症状条目 ≥7 项，且两个判定项都为「是」。这是一生回顾，不是近两周自评。'
        },
        {
          type: 'prose',
          eyebrow: 'SENSITIVITY & SPECIFICITY',
          title: '阳性可靠，阴性不能排除',
          body: 'MDQ 的特点的高特异性（约 93%–95%）与偏低敏感性（约 43%–58%）：阳性结果比较可靠，值得尽快做专业评估；但阴性结果不能用来排除双相障碍，尤其是你或家人曾观察到明显不同的时期时。筛查阳性不等于诊断，最终判断需要精神科医生结合病史与长期观察。'
        },
        {
          type: 'list',
          eyebrow: 'SYMPTOMS',
          title: endorsed.length ? '你报告的症状表现' : '没有报告的症状条目',
          items: (endorsed.length ? endorsed : D.mdqItems.slice(0, 3)).map((item) => `${item.short}：${item.text}`)
        },
        {
          type: 'tips',
          eyebrow: 'NEXT STEP',
          title: '这个结果怎么用',
          items: tips
        }
      ],
      note: `${test.note} 中国大陆可拨打全国统一心理援助热线 12356（以当地开通情况为准），紧急情况请拨打 120 / 110。`,
      symptomCount,
      sameEpisode,
      functionalImpact,
      // 筛查阳性不是「严重度分级」，用偏重的珊瑚色提醒，而不是直接标成最重。
      severity: positive ? 3 : 0,
      screening: positive
    };
  }

  function scoreItq(answers) {
    const test = D.tests.find((t) => t.id === 'itq');
    assertAnswers(answers, test.count);

    const scores = answers.map((answer, index) => {
      const value = Number(answer);
      if (!Number.isInteger(value) || value < 0 || value > 4) {
        throw new Error(`ITQ 第 ${index + 1} 题的答案无效`);
      }
      return value;
    });

    const byKey = {};
    D.itqItems.forEach((item, index) => { byKey[item.key] = scores[index]; });
    const anyPresent = (keys) => keys.some((key) => byKey[key] >= 2);

    // ICD-11 诊断算法：症状达到「中等程度」(≥2) 才算存在，不使用总分截断。
    const clusters = {
      intrusion: anyPresent(['P1', 'P2', 'P3']),
      avoidance: anyPresent(['P4', 'P5']),
      threat: anyPresent(['P6']),
      affect: anyPresent(['C1', 'C2']),
      self: anyPresent(['C3', 'C4']),
      relation: anyPresent(['C5', 'C6'])
    };
    const impairment = byKey.F1 >= 2;
    const ptsd = clusters.intrusion && clusters.avoidance && clusters.threat && impairment;
    const cptsd = ptsd && clusters.affect && clusters.self && clusters.relation;
    const anySymptom = Object.values(clusters).some(Boolean);
    const status = cptsd ? 'cptsd' : ptsd ? 'ptsd' : (anySymptom && impairment) ? 'partial' : 'none';

    const statusText = {
      cptsd: 'CPTSD 可能',
      ptsd: 'PTSD 可能',
      partial: '部分症状',
      none: '未达标准'
    };
    const headline = {
      cptsd: '符合 ICD-11 复杂 PTSD 的可能病例标准',
      ptsd: '符合 ICD-11 PTSD 的可能病例标准',
      partial: '有部分创伤相关症状，但未满足完整算法',
      none: '按 ICD-11 算法未达到可能病例标准'
    };
    const tagline = {
      cptsd: '这不只是「想太多」，而是创伤改变了你的调节方式。',
      ptsd: '这些反应是在极端经历之后出现的，它们值得被专业地看见。',
      partial: '症状不必「凑齐」才值得被照顾。',
      none: '没有达到算法标准，不代表你的感受不重要。'
    };

    const dimensions = D.itqItems.map((item, index) => {
      const score = scores[index];
      return {
        key: item.key,
        cluster: item.cluster,
        name: item.short,
        pct: Math.round((score / 4) * 100),
        valueText: `${score} 分`,
        labelText: `${item.short} ${score} 分`,
        score,
        highlight: score >= 2,
        note: item.cluster === 'impairment'
          ? score >= 2 ? '这些症状已经明显影响日常功能。' : '目前尚未报告明显的功能影响。'
          : score >= 2 ? '这一症状达到「中等程度」以上。' : score === 1 ? '有轻微表现。' : '目前没有这一症状。'
      };
    });

    const clusterLabels = {
      intrusion: '再体验', avoidance: '回避', threat: '威胁感',
      affect: '情绪调节', self: '自我认知', relation: '人际关系'
    };
    const met = Object.keys(clusters).filter((key) => clusters[key]).map((key) => clusterLabels[key]);
    const unmet = Object.keys(clusters).filter((key) => !clusters[key]).map((key) => clusterLabels[key]);

    const tips = [];
    if (cptsd || ptsd) {
      tips.push('建议尽快寻找创伤知情的心理服务（如心理治疗师或精神科），评估是否需要专业干预。');
      tips.push('把触发场景、身体反应和回避行为记录下来，它们能帮助治疗师更快理解你的处境。');
      tips.push('如果症状持续影响睡眠、工作或关系，不必先「自行调整」——创伤反应不是靠意志力解决的。');
    } else {
      tips.push('如果症状只在特定场景出现，可以先观察它们的频率与触发因素。');
      tips.push('稳定的睡眠、可信任的人际支持，是创伤后恢复的基础条件。');
      tips.push('如果这些感受持续存在或加重，可以寻求创伤知情的心理咨询，不必等到达到诊断标准。');
    }
    if (!impairment && anySymptom) {
      tips.push('目前尚未报告明显功能影响；若未来影响到工作、家庭或社交，建议重新评估。');
    }

    return {
      testId: 'itq',
      tone: 'lilac',
      label: 'ITQ 创伤反应筛查 · ICD-11',
      displayValue: statusText[status],
      displayCaption: '按诊断算法判定',
      headline: headline[status],
      tagline: tagline[status],
      summary: `依据 ICD-11 诊断算法（症状达到「中等程度」以上才算存在）：再体验 ${clusters.intrusion ? '符合' : '未符合'}、回避 ${clusters.avoidance ? '符合' : '未符合'}、威胁感 ${clusters.threat ? '符合' : '未符合'}；情绪调节 ${clusters.affect ? '符合' : '未符合'}、自我认知 ${clusters.self ? '符合' : '未符合'}、人际关系 ${clusters.relation ? '符合' : '未符合'}；功能影响 ${impairment ? '存在' : '未报告'}。${met.length ? `本次符合的簇：${met.join('、')}。` : ''}${unmet.length ? `未符合的簇：${unmet.join('、')}。` : ''}这是「可能病例」的筛查判定，不是诊断。`,
      chart: {
        type: 'bars',
        items: dimensions.slice(0, 12).map((dimension) => ({
          key: dimension.key,
          label: dimension.key,
          name: dimension.name,
          pct: dimension.pct,
          valueText: dimension.valueText,
          highlight: dimension.highlight,
          color: dimension.highlight ? '#b8a4f5' : '#5c6459'
        })),
        max: 100
      },
      dimensions,
      dimsTitle: '12 个症状条目与功能影响',
      blocks: [
        {
          type: 'prose',
          eyebrow: 'NOT A CUTOFF SCORE',
          title: 'ITQ 不用总分截断，而用诊断算法',
          body: 'ITQ 与 ICD-11 诊断标准对齐。它不设「总分超过多少就算阳性」的界线，而是要求症状达到「中等程度」以上，并按簇组合判定：PTSD 需要再体验、回避、威胁感三个簇各至少一项，且有功能损害；CPTSD 在此基础上，还要求情绪调节、自我认知、人际关系三个簇各至少一项。本次结果按这一算法给出「可能病例」判定，而非诊断。'
        },
        {
          type: 'list',
          eyebrow: 'SYMPTOM CLUSTERS',
          title: met.length ? '本次符合的症状簇' : '本次没有符合的症状簇',
          items: (met.length ? met : Object.keys(clusterLabels).map((key) => clusterLabels[key])).map((label) => `${label}：${met.includes(label) ? '本次达到「中等程度」以上，符合算法要求。' : '本次未达到算法要求。'}`)
        },
        {
          type: 'prose',
          eyebrow: 'ABOUT THESE QUESTIONS',
          title: '抢救记忆不是把它讲一遍',
          body: '这道问卷会问到创伤相关的记忆、噩梦、回避和情绪变化。回忆这些内容可能带来不适。你可以随时停下，换一个稳定的时间再回来；如果症状持续影响生活，请优先寻找创伤知情的心理服务。'
        },
        {
          type: 'tips',
          eyebrow: 'NEXT STEP',
          title: '接下来可以做的事',
          items: tips
        }
      ],
      note: `${test.note} 中国大陆可拨打全国统一心理援助热线 12356（以当地开通情况为准），紧急情况请拨打 120 / 110。`,
      status,
      clusters,
      impairment,
      severity: status === 'cptsd' ? 4 : status === 'ptsd' ? 3 : status === 'partial' ? 1 : 0,
      screening: ptsd || cptsd
    };
  }

  /* ---------------- 第二批临床自评量表（规格驱动） ---------------- */

  function fillTemplate(template, context) {
    if (typeof template === 'function') return String(template(context));
    return String(template).replace(/\{(\w+)\}/g, (match, key) => {
      if (context[key] === undefined) return match;
      if (key === 'band' && context.band && typeof context.band === 'object') return context.band.shortTitle;
      return String(context[key]);
    });
  }

  function clinicalBand(bands, score) {
    return bands.find((band) => score >= band.min && score <= band.max) || bands[bands.length - 1];
  }

  function scoreClinical(test, answers) {
    const spec = test.scoring;
    assertAnswers(answers, test.count);

    const itemScores = test.questions.map((question, index) => {
      const options = question.options || test.scale || [];
      const value = Number(answers[index]);
      if (!options.some((option) => Number(option.value) === value)) {
        throw new Error(`${test.title} 第 ${index + 1} 题的答案无效`);
      }
      const reverseSum = spec.reverseSum !== undefined ? spec.reverseSum : 0;
      const scored = question.reverse ? reverseSum - value : value;
      return scored * (spec.weight || 1);
    });

    const total = itemScores.reduce((sum, value) => sum + value, 0);
    const withBands = spec.bandMode === 'highest-subscale' || spec.bandMode === 'pair';

    const dims = (spec.subscales || test.questions.map((question, index) => ({
      key: `Q${index + 1}`,
      name: question.short,
      short: question.short,
      code: `Q${index + 1}`,
      items: [index],
      max: Math.max(...(question.options || test.scale || [{ value: 0 }]).map((option) => Number(option.value))) * (spec.weight || 1),
      min: 0
    }))).map((subscale) => {
      const score = subscale.items.reduce((sum, index) => sum + itemScores[index], 0);
      const max = subscale.max;
      const min = subscale.min || 0;
      const span = Math.max(1, max - min);
      const percent = clamp(Math.round(((score - min) / span) * 100), 0, 100);
      const band = withBands ? clinicalBand(spec.bands, score) : null;
      return {
        key: subscale.key,
        name: subscale.name,
        short: subscale.short || subscale.name,
        code: subscale.code || subscale.key,
        score,
        max,
        min,
        pct: percent,
        valueText: `${score} / ${max}`,
        labelText: `${subscale.short || subscale.name} ${score}`,
        highlight: percent >= 50,
        band,
        note: ''
      };
    });

    // 维度说明依赖 band / 是否正确作答，放在第二轮补写，避免引用未完成对象。
    dims.forEach((dimension, index) => {
      const subscale = (spec.subscales || [])[index];
      if (subscale) {
        const desc = subscale.desc || '';
        // 说明自带句号时不再加空格，避免「。 本次」中间多出一格。
        const sep = /[。！？.!?]$/.test(desc) ? '' : ' ';
        const bandText = dimension.band
          ? `${sep}本次处于「${dimension.band.shortTitle}」范围。`
          : `${sep}${
            dimension.pct >= 50 ? '这一面比较突出。' : dimension.pct > 0 ? '这一面有一些信号。' : '这一面暂不明显。'
          }`;
        dimension.note = `${desc}${bandText}`;
      } else {
        const question = test.questions[index];
        const isSafety = spec.safety && spec.safety.index === index;
        const levelText = dimension.pct >= 67
          ? '这一项比较明显。'
          : dimension.pct >= 34 ? '这一项有一些表现。' : dimension.pct > 0 ? '这一项偶尔出现。' : '这一项几乎没有出现。';
        const reverseText = question.reverse
          ? (spec.reverseNote || '反向计分：得分越高，表示对应的积极感受越少。')
          : '';
        dimension.note = isSafety
          ? '出现这类念头时，请立即告诉一个可信任的人，并联系专业支持。'
          : `${reverseText}${levelText}`;
        dimension.valueText = `${dimension.score} 分`;
        dimension.labelText = `${question.short} ${dimension.score} 分`;
      }
    });

    const ranked = [...dims].filter((dimension) => dimension.score > 0).sort((a, b) => b.pct - a.pct);
    const topDim = ranked[0] || dims[0];

    let band;
    if (spec.bandMode === 'highest-subscale') {
      const highest = dims.reduce((best, dimension) => (
        dimension.pct > best.pct ? dimension : best
      ), dims[0]);
      band = highest.band;
    } else if (spec.bandMode === 'pair') {
      const highest = dims.reduce((best, dimension) => (
        spec.bands.indexOf(dimension.band) > spec.bands.indexOf(best.band) ? dimension : best
      ), dims[0]);
      band = highest.band;
    } else {
      band = clinicalBand(spec.bands, total);
    }

    const safety = Boolean(spec.safety && itemScores[spec.safety.index] > 0);
    const parts = dims.map((dimension) => (
      dimension.band
        ? `${dimension.name} ${dimension.score} / ${dimension.max}（${dimension.band.shortTitle}）`
        : `${dimension.name} ${dimension.score} / ${dimension.max}`
    )).join('、');

    const fear = test.id === 'lsas'
      ? dims.filter((dimension) => dimension.key === 'PF' || dimension.key === 'SF').reduce((sum, dimension) => sum + dimension.score, 0)
      : 0;
    const avoid = test.id === 'lsas'
      ? dims.filter((dimension) => dimension.key === 'PA' || dimension.key === 'SA').reduce((sum, dimension) => sum + dimension.score, 0)
      : 0;

    const stateDim = dims[0];
    const traitDim = dims[1];
    const context = {
      total,
      max: spec.max,
      dims,
      band,
      bandTitle: band.title,
      bandDesc: band.description,
      bandShort: band.shortTitle,
      topDim,
      parts,
      fear,
      avoid,
      state: stateDim ? stateDim.score : '',
      trait: traitDim ? traitDim.score : '',
      stateText: stateDim && stateDim.band ? `${stateDim.name}处于「${stateDim.band.shortTitle}」范围。` : '',
      traitText: traitDim && traitDim.band ? `${traitDim.name}处于「${traitDim.band.shortTitle}」范围。` : '',
      top: ranked.length ? `更突出的是「${topDim.name}」（${topDim.valueText}）。` : ''
    };

    let displayValue;
    if (spec.display.mode === 'pair') {
      displayValue = spec.displayValue
        ? fillTemplate(spec.displayValue, context)
        : `${stateDim.score} / ${traitDim.score}`;
    } else {
      displayValue = String(total);
    }

    const headline = spec.headline ? fillTemplate(spec.headline, context) : band.title;
    const tagline = spec.tagline ? fillTemplate(spec.tagline, context) : band.tagline;
    const summary = fillTemplate(spec.copy.summary, context);

    const signalItems = ranked.length
      ? ranked.slice(0, 3).map((dimension) => `${dimension.name}：${dimension.note}`)
      : spec.copy.emptySignals;

    let chart;
    if (spec.chart === 'radar') {
      chart = {
        type: 'radar',
        axes: dims.map((dimension) => ({
          key: dimension.key,
          label: dimension.short,
          short: dimension.short,
          pct: dimension.pct,
          valueText: dimension.valueText
        })),
        max: 100
      };
    } else if (spec.chart === 'bars') {
      chart = {
        type: 'bars',
        items: dims.map((dimension) => ({
          key: dimension.key,
          label: dimension.code,
          name: dimension.name,
          pct: dimension.pct,
          valueText: dimension.valueText,
          highlight: Boolean(dimension.band && dimension.band.key !== spec.bands[0].key),
          color: dimension.band ? dimension.band.color : '#b9ad9d'
        })),
        max: 100
      };
    } else {
      chart = {
        type: 'gauge',
        score: total,
        max: spec.max,
        ticks: spec.ticks,
        bandKey: band.key,
        bandLabel: band.shortTitle,
        color: band.color,
        scoreLabel: '总分',
        ariaLabel: `${test.title} 总分 ${total} 分，满分 ${spec.max} 分，${band.title}`
      };
    }

    const tips = (spec.copy.tips[band.level] || spec.copy.tips.mid).slice(0, 4);
    if (safety) tips.unshift(spec.safety.text);

    return {
      testId: test.id,
      tone: test.tone,
      label: `${test.title} · ${spec.timeframe || '自评'}`,
      displayValue,
      displayUnit: spec.display.unit,
      displayCaption: spec.display.caption,
      headline,
      tagline,
      summary,
      chart,
      dimensions: dims,
      dimsTitle: spec.dimsTitle || '各条目的症状分布',
      blocks: [
        {
          type: 'prose',
          eyebrow: 'WHAT THIS SCORE MEANS',
          title: '这份分数在说什么',
          body: fillTemplate(spec.copy.meaning, context)
        },
        {
          type: 'list',
          eyebrow: 'SIGNALS',
          title: spec.copy.signalsTitle,
          items: signalItems
        },
        {
          type: 'prose',
          eyebrow: spec.copy.lens.eyebrow,
          title: spec.copy.lens.title,
          body: spec.copy.lens.body
        },
        {
          type: 'duo',
          title: '关于这份结果',
          items: spec.copy.duo
        },
        {
          type: 'tips',
          eyebrow: 'SMALL STEPS',
          title: band.level === 'low' ? '继续保持' : '接下来可以做什么',
          items: tips
        }
      ],
      note: `${safety ? `${spec.safety.text} ` : ''}${test.note} 中国大陆可拨打全国统一心理援助热线 12356（以当地开通情况为准），紧急情况请拨打 120 / 110。`,
      bandKey: band.key,
      bandColor: band.color,
      severity: severityOf(band.color),
      screening: band.level !== 'low',
      safety,
      topDimensions: ranked.slice(0, 3).map((dimension) => dimension.key)
    };
  }

  // 这些是「筛查类」量表：条目的 highlight 表示该项明显偏高，
  // 结果页只列这些重点项目，不把每个条目都铺出来。
  const SCREENING_IDS = new Set(['scl90', 'phq9', 'pdq4', 'gad7', 'mdq', 'itq']);

  function scoreTest(testId, answers) {
    const test = D.tests.find((t) => t.id === testId);
    if (!test) throw new Error(`未知测试：${testId}`);
    let result;
    if (test.scoring) result = scoreClinical(test, answers);
    else if (testId === 'mbti') result = scoreMbti(answers);
    else if (testId === 'bigfive') result = scoreBigFive(answers);
    else if (testId === 'stress') result = scoreStress(answers);
    else if (testId === 'attachment') result = scoreAttachment(answers);
    else if (testId === 'career') result = scoreCareer(answers);
    else if (testId === 'scl90') result = scoreScl90(answers);
    else if (testId === 'phq9') result = scorePhq9(answers);
    else if (testId === 'pdq4') result = scorePdq4(answers);
    else if (testId === 'gad7') result = scoreGad7(answers);
    else if (testId === 'mdq') result = scoreMdq(answers);
    else if (testId === 'itq') result = scoreItq(answers);
    else throw new Error(`该测试暂不计分：${testId}`);
    if (test.scoring || SCREENING_IDS.has(testId)) result.dimsOnlyFlagged = true;
    return result;
  }

  const api = { scoreTest, stressBand, STRESS_BANDS, SCL90_BANDS, PHQ9_BANDS, GAD7_BANDS, traitLevel };
  root.PsyEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
export type GlowStatus = 'ignited' | 'pausing';

export type GlowRooftopId =
  | 'west-village'
  | 'soho'
  | 'dumbo'
  | 'williamsburg'
  | 'les'
  | 'midtown'
  | 'brooklyn-heights';

export type GlowConnectionStage = 'idle' | 'pending' | 'connected';

export interface GlowChatMessage {
  id: string;
  sender: 'me' | 'peer';
  text: string;
  sentAtMs: number;
}

export interface GlowConnection {
  stage: GlowConnectionStage;
  myEmoji?: string;
  peerEmoji?: string;
  knockedAtMs?: number;
  connectedAtMs?: number;
  messages: GlowChatMessage[];
  replyCursor: number;
}

export interface GlowBeacon {
  id: string;
  rooftopId: GlowRooftopId;
  district: string;
  districtCn: string;
  status: GlowStatus;
  sinceAtMs: number;
  /** Remaining minutes shown when status === 'pausing' */
  pauseRemainingMin?: number;
  tag?: string;
  isOwn?: boolean;
  isDemo?: boolean;
  connection: GlowConnection;
}

export interface CompanionWhisper {
  id: string;
  fromDistrict: string;
  message: string;
  receivedAtMs: number;
}

export interface GlowPrefs {
  hideDistrict: boolean;
}

export const GLOW_STORAGE_KEY = 'ember_glow_handshake_v2';
export const GLOW_PREFS_KEY = 'ember_glow_prefs_v1';
export const GLOW_MAX_CHAT_LEN = 80;

export const GLOW_GREETING_EMOJIS: ReadonlyArray<{ emoji: string; label: string }> = [
  { emoji: '👋', label: '轻挥手' },
  { emoji: '✨', label: '送星芒' },
  { emoji: '🌙', label: '夜安' },
  { emoji: '☕', label: '共饮一杯' },
  { emoji: '🌬️', label: '同吹晚风' },
  { emoji: '🕯️', label: '点一盏灯' },
];

/**
 * Future Cloudflare Workers API endpoint (optional).
 * When unset, Ember runs the self-contained interactive NYC V1 Handshake Demo Engine.
 */
export const GLOW_API_BASE =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_GLOW_API_BASE?.trim() ?? '';

export const IS_GLOW_DEMO_MODE = GLOW_API_BASE.length === 0;

export function sanitizeChatText(raw: string): string {
  const cleaned = raw
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/www\.\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(cleaned).slice(0, GLOW_MAX_CHAT_LEN).join('');
}

function emptyConnection(): GlowConnection {
  return {
    stage: 'idle',
    messages: [],
    replyCursor: 0,
  };
}

export function createDemoNycBeacons(nowMs = Date.now()): GlowBeacon[] {
  return [
    {
      id: 'demo-dumbo',
      rooftopId: 'dumbo',
      district: 'DUMBO',
      districtCn: 'DUMBO 河岸',
      status: 'pausing',
      sinceAtMs: nowMs - 4 * 60_000,
      pauseRemainingMin: 11,
      isDemo: true,
      connection: emptyConnection(),
    },
    {
      id: 'demo-soho',
      rooftopId: 'soho',
      district: 'SoHo',
      districtCn: 'SoHo 阁楼',
      status: 'ignited',
      sinceAtMs: nowMs - 8 * 60_000,
      tag: '放空',
      isDemo: true,
      connection: emptyConnection(),
    },
    {
      id: 'demo-williamsburg',
      rooftopId: 'williamsburg',
      district: 'Williamsburg',
      districtCn: 'Williamsburg 河畔',
      status: 'ignited',
      sinceAtMs: nowMs - 15 * 60_000,
      tag: '晚风',
      isDemo: true,
      connection: emptyConnection(),
    },
    {
      id: 'demo-les',
      rooftopId: 'les',
      district: 'LES',
      districtCn: '下东区天台',
      status: 'pausing',
      sinceAtMs: nowMs - 21 * 60_000,
      pauseRemainingMin: 7,
      isDemo: true,
      connection: emptyConnection(),
    },
  ];
}

export function loadGlowBeacons(nowMs = Date.now()): GlowBeacon[] {
  try {
    const raw = window.localStorage.getItem(GLOW_STORAGE_KEY);
    if (!raw) return createDemoNycBeacons(nowMs);
    const parsed = JSON.parse(raw) as GlowBeacon[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return createDemoNycBeacons(nowMs);
    }
    return parsed.map((b) => ({
      ...b,
      connection: b.connection ?? emptyConnection(),
    }));
  } catch {
    return createDemoNycBeacons(nowMs);
  }
}

export function saveGlowBeacons(beacons: GlowBeacon[]): void {
  try {
    window.localStorage.setItem(GLOW_STORAGE_KEY, JSON.stringify(beacons));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadGlowPrefs(): GlowPrefs {
  try {
    const raw = window.localStorage.getItem(GLOW_PREFS_KEY);
    if (!raw) return { hideDistrict: false };
    const parsed = JSON.parse(raw) as Partial<GlowPrefs>;
    return { hideDistrict: Boolean(parsed.hideDistrict) };
  } catch {
    return { hideDistrict: false };
  }
}

export function saveGlowPrefs(prefs: GlowPrefs): void {
  try {
    window.localStorage.setItem(GLOW_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

/**
 * Step 1: Send a Star + Emoji knock to initiate a quiet handshake (no text allowed yet).
 */
export function initiateStarKnock(
  beacons: GlowBeacon[],
  id: string,
  emoji: string,
  nowMs = Date.now()
): { next: GlowBeacon[]; didKnock: boolean } {
  let didKnock = false;
  const next = beacons.map((b) => {
    if (b.id !== id || b.isOwn || b.connection.stage !== 'idle') return b;
    didKnock = true;
    return {
      ...b,
      connection: {
        ...b.connection,
        stage: 'pending' as const,
        myEmoji: emoji,
        knockedAtMs: nowMs,
      },
    };
  });
  return { next, didKnock };
}

/**
 * Picks a fitting, understated reply emoji for demo handshakes.
 */
export function pickDemoReplyEmoji(rooftopId: GlowRooftopId, myEmoji: string): string {
  if (myEmoji === '☕') return '🌬️';
  if (myEmoji === '🌙') return '🕯️';
  if (myEmoji === '👋') return '✨';
  if (rooftopId === 'dumbo') return '☕';
  if (rooftopId === 'soho') return '🌙';
  if (rooftopId === 'williamsburg') return '🌬️';
  return '✨';
}

/**
 * Step 2: Peer accepts the Star knock and replies with an Emoji -> conversation is now established!
 */
export function acceptStarKnockWithEmoji(
  beacons: GlowBeacon[],
  id: string,
  peerEmoji: string,
  nowMs = Date.now()
): { next: GlowBeacon[]; didConnect: boolean } {
  let didConnect = false;
  const next = beacons.map((b) => {
    if (b.id !== id || b.connection.stage !== 'pending') return b;
    didConnect = true;
    return {
      ...b,
      connection: {
        ...b.connection,
        stage: 'connected' as const,
        peerEmoji,
        connectedAtMs: nowMs,
      },
    };
  });
  return { next, didConnect };
}

/**
 * Step 3: Only after mutual emoji handshake (stage === 'connected') can text messages be sent.
 */
export function appendChatMessage(
  beacons: GlowBeacon[],
  id: string,
  sender: 'me' | 'peer',
  rawText: string,
  nowMs = Date.now()
): { next: GlowBeacon[]; message: GlowChatMessage | null } {
  const clean = sanitizeChatText(rawText);
  if (!clean) return { next: beacons, message: null };

  let created: GlowChatMessage | null = null;
  const next = beacons.map((b) => {
    if (b.id !== id || b.connection.stage !== 'connected') return b;
    created = {
      id: `msg-${sender}-${nowMs}-${b.connection.messages.length}`,
      sender,
      text: clean,
      sentAtMs: nowMs,
    };
    return {
      ...b,
      connection: {
        ...b.connection,
        messages: [...b.connection.messages, created],
        replyCursor: sender === 'peer' ? b.connection.replyCursor + 1 : b.connection.replyCursor,
      },
    };
  });

  return { next, message: created };
}

/**
 * Generates a grounded, natural NYC same-city demo reply matching the user's message.
 */
export function generateDemoPeerReply(beacon: GlowBeacon, userText: string): string {
  const t = userText.toLowerCase();
  if (t.includes('雨') || t.includes('冷') || t.includes('风')) {
    return beacon.rooftopId === 'dumbo'
      ? '河边风确实有点凉，不过吹着挺清醒的。'
      : '嗯，刚起风了，街面还有点潮。';
  }
  if (t.includes('忍') || t.includes('戒') || t.includes('第几') || t.includes('少抽')) {
    return beacon.status === 'pausing'
      ? '我刚设了十来分钟倒计时，打算靠喝水撑过去，你呢？'
      : '今天已经比昨天少两根了，慢慢拉长间隔吧。';
  }
  if (t.includes('睡') || t.includes('晚安') || t.includes('早点') || t.includes('困')) {
    return '嗯，抽完吹完这阵风我也准备睡了，晚安。';
  }
  if (t.includes('加班') || t.includes('忙') || t.includes('累') || t.includes('工作')) {
    return '辛苦了，忙完能站着发会儿呆也挺难得的。';
  }
  if (t.includes('喝') || t.includes('咖啡') || t.includes('茶') || t.includes('酒')) {
    return '我手边也刚好有杯热的，配这阵晚风挺舒服。';
  }

  const bankByRoof: Record<GlowRooftopId, string[]> = {
    dumbo: [
      '刚接住你的星芒，布鲁克林大桥这边今晚很安静。',
      '谢谢你陪着撑过这几分钟，感觉没那么手痒了。',
      '刚看见一艘渡轮开过东河，你在河对岸哪边？',
      '挺神奇的，不用多说什么，知道对面有人亮着灯就挺好。',
    ],
    soho: [
      '刚走出门透口气，楼下人已经散得差不多了。',
      '你也还没睡呀，这一根慢慢抽完就回屋吧。',
      '百老汇那边路灯还亮着，今晚节奏总算慢下来了。',
      '有意思，隔着几条街还能这样安静聊两句。',
    ],
    williamsburg: [
      '在河边吹了会儿风，对岸曼哈顿的灯看得特别清楚。',
      '嗯，今晚比平时慢了一点，没急着连抽。',
      '听见远处还有点车声，但天台上很静。',
      '聊完这两句也该回去休息了，慢点抽。',
    ],
    les: [
      '谢谢你的星芒，我正盯着怀表等这几分钟过去。',
      '手边放了杯温水，转移下注意力居然真的管用。',
      '下东区这会儿总算彻底安静下来了。',
      '撑完这一段我就关灯睡觉啦，晚安。',
    ],
    midtown: ['刚忙完手头的事，站窗边歇两分钟。'],
    'brooklyn-heights': ['河岸边风很柔，今晚挺舒服的。'],
    'west-village': ['收到你的星芒了。'],
  };

  const bank = bankByRoof[beacon.rooftopId] ?? bankByRoof.dumbo;
  return bank[beacon.connection.replyCursor % bank.length];
}

/**
 * Gently ends an established conversation (or cancels a pending knock) and returns rooftop to idle.
 */
export function resetBeaconConnection(beacons: GlowBeacon[], id: string): GlowBeacon[] {
  return beacons.map((b) => (b.id === id ? { ...b, connection: emptyConnection() } : b));
}

/**
 * Lights up user's own Lower Manhattan rooftop beacon (called optionally from StageView archive toggle).
 */
export function lightOwnRooftopStatus(
  beacons: GlowBeacon[],
  opts: { status: GlowStatus; tag?: string; hideDistrict?: boolean; nowMs?: number }
): GlowBeacon[] {
  const nowMs = opts.nowMs ?? Date.now();
  const own: GlowBeacon = {
    id: 'own-west-village',
    rooftopId: 'west-village',
    district: opts.hideDistrict ? 'Far Shore' : 'Lower Manhattan',
    districtCn: opts.hideDistrict ? '远方河岸 · 你' : '下城屋顶 · 你',
    status: opts.status,
    sinceAtMs: nowMs,
    pauseRemainingMin: opts.status === 'pausing' ? 15 : undefined,
    tag: opts.tag,
    isOwn: true,
    isDemo: false,
    connection: emptyConnection(),
  };
  const others = beacons.filter((b) => !b.isOwn);
  return [...others, own];
}

export function createCompanionWhisper(fromDistrict = 'DUMBO 河岸', nowMs = Date.now()): CompanionWhisper {
  return {
    id: `whisper-${nowMs}`,
    fromDistrict,
    message: `来自 ${fromDistrict} 的一点夜光，陪你撑过这一刻`,
    receivedAtMs: nowMs,
  };
}

export function countLiveGlowBeacons(beacons: GlowBeacon[]): number {
  return beacons.filter((b) => !b.isOwn).length;
}

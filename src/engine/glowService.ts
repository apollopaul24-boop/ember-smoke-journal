export type GlowStatus = 'ignited' | 'pausing' | 'afterglow';

export type GlowRooftopId =
  | 'west-village'
  | 'soho'
  | 'dumbo'
  | 'williamsburg'
  | 'les'
  | 'midtown'
  | 'brooklyn-heights';

export interface GlowBeacon {
  id: string;
  rooftopId: GlowRooftopId;
  district: string;
  districtCn: string;
  status: GlowStatus;
  text: string;
  createdAtMs: number;
  /** Remaining minutes shown when status === 'pausing' */
  pauseRemainingMin?: number;
  ripplesCount: number;
  tag?: string;
  isOwn?: boolean;
  isDemo?: boolean;
  hasRippledByMe?: boolean;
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

export const GLOW_STORAGE_KEY = 'ember_glow_demo_v1';
export const GLOW_PREFS_KEY = 'ember_glow_prefs_v1';
export const GLOW_MAX_TEXT_LEN = 36;

/**
 * Future Cloudflare Workers API endpoint (optional).
 * When unset, Ember runs the self-contained interactive NYC Riverfront Demo Engine.
 */
export const GLOW_API_BASE =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_GLOW_API_BASE?.trim() ?? '';

export const IS_GLOW_DEMO_MODE = GLOW_API_BASE.length === 0;

export function sanitizeGlowText(raw: string): string {
  const cleaned = raw
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/www\.\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(cleaned).slice(0, GLOW_MAX_TEXT_LEN).join('');
}

export function createDemoNycBeacons(nowMs = Date.now()): GlowBeacon[] {
  return [
    {
      id: 'demo-dumbo',
      rooftopId: 'dumbo',
      district: 'DUMBO',
      districtCn: 'DUMBO 河岸天台',
      status: 'pausing',
      text: '布鲁克林大桥下的灯一排排亮着，泡了杯洋甘菊，试着靠晚风顶过这一波。',
      createdAtMs: nowMs - 3 * 60_000,
      pauseRemainingMin: 11,
      ripplesCount: 5,
      isDemo: true,
    },
    {
      id: 'demo-soho',
      rooftopId: 'soho',
      district: 'SoHo',
      districtCn: 'SoHo 阁楼天台',
      status: 'ignited',
      text: '刚出地铁口下起小雨，街角老爵士酒吧刚散场，百老汇水面反着暖黄路灯。',
      createdAtMs: nowMs - 7 * 60_000,
      ripplesCount: 4,
      tag: '放空',
      isDemo: true,
    },
    {
      id: 'demo-williamsburg',
      rooftopId: 'williamsburg',
      district: 'Williamsburg',
      districtCn: 'Williamsburg 河岸',
      status: 'ignited',
      text: '站在河边看着对岸曼哈顿的灯火，风很清，把这一根慢慢抽完就去睡。',
      createdAtMs: nowMs - 14 * 60_000,
      ripplesCount: 3,
      tag: '夜风',
      isDemo: true,
    },
    {
      id: 'demo-les',
      rooftopId: 'les',
      district: 'LES',
      districtCn: '下东区天台',
      status: 'pausing',
      text: '听见外面开始下小雨了，把打火机放进了抽屉，多撑十分钟再说。',
      createdAtMs: nowMs - 19 * 60_000,
      pauseRemainingMin: 7,
      ripplesCount: 6,
      isDemo: true,
    },
    {
      id: 'demo-midtown',
      rooftopId: 'midtown',
      district: 'Midtown',
      districtCn: '中城露台',
      status: 'afterglow',
      text: '改完最后一页方案，推开窗听见远处渡轮与车流渐远的声音。',
      createdAtMs: nowMs - 4 * 3600_000,
      ripplesCount: 2,
      tag: '工作间隙',
      isDemo: true,
    },
    {
      id: 'demo-bk-heights',
      rooftopId: 'brooklyn-heights',
      district: 'Brooklyn Heights',
      districtCn: '布鲁克林高地',
      status: 'afterglow',
      text: '兜里的烟没拆，站在河岸吹完这阵晚风就慢慢走回家。',
      createdAtMs: nowMs - 8 * 3600_000,
      ripplesCount: 4,
      isDemo: true,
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
    return parsed;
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

export function publishOwnGlowBeacon(
  beacons: GlowBeacon[],
  opts: {
    text: string;
    status: 'ignited' | 'pausing';
    tag?: string;
    hideDistrict?: boolean;
    nowMs?: number;
  }
): { next: GlowBeacon[]; created: GlowBeacon | null } {
  const clean = sanitizeGlowText(opts.text);
  if (!clean) return { next: beacons, created: null };
  const nowMs = opts.nowMs ?? Date.now();
  const created: GlowBeacon = {
    id: `own-${nowMs}`,
    rooftopId: 'west-village',
    district: opts.hideDistrict ? 'Far Shore' : 'West Village',
    districtCn: opts.hideDistrict ? '远方河岸 · 你' : 'West Village 天台 · 你',
    status: opts.status,
    text: clean,
    createdAtMs: nowMs,
    pauseRemainingMin: opts.status === 'pausing' ? 15 : undefined,
    ripplesCount: 0,
    tag: opts.tag,
    isOwn: true,
    isDemo: false,
  };
  const filtered = beacons.filter((b) => !b.isOwn);
  return { next: [created, ...filtered], created };
}

export function sendRippleToBeacon(beacons: GlowBeacon[], id: string): { next: GlowBeacon[]; didRipple: boolean } {
  let didRipple = false;
  const next = beacons.map((b) => {
    if (b.id !== id || b.hasRippledByMe) return b;
    didRipple = true;
    return {
      ...b,
      ripplesCount: b.ripplesCount + 1,
      hasRippledByMe: true,
    };
  });
  return { next, didRipple };
}

export function dismissGlowBeacon(beacons: GlowBeacon[], id: string): GlowBeacon[] {
  return beacons.filter((b) => b.id !== id);
}

export function receiveSimulatedEchoOnOwnBeacon(beacons: GlowBeacon[]): GlowBeacon[] {
  return beacons.map((b) => (b.isOwn ? { ...b, ripplesCount: b.ripplesCount + 1 } : b));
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
  return beacons.filter((b) => b.status === 'ignited' || b.status === 'pausing').length;
}

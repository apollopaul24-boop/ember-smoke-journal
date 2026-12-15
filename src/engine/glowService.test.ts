import { describe, expect, it } from 'vitest';
import {
  GLOW_MAX_TEXT_LEN,
  countLiveGlowBeacons,
  createDemoNycBeacons,
  dismissGlowBeacon,
  publishOwnGlowBeacon,
  sanitizeGlowText,
  sendRippleToBeacon,
} from './glowService';

describe('glowService (Night Window · Glow demo & protocol)', () => {
  it('strips URLs and caps note length at 36 characters', () => {
    const dirty = '看看这个 https://spam.example.com/abc 阳台风很轻，布鲁克林大桥下的灯一排排亮着，试着慢慢呼吸完今晚的夜风呀';
    const clean = sanitizeGlowText(dirty);
    expect(clean).not.toContain('http');
    expect(Array.from(clean).length).toBeLessThanOrEqual(GLOW_MAX_TEXT_LEN);
  });

  it('publishes own rooftop beacon, replaces previous own beacon, and updates live count', () => {
    const initial = createDemoNycBeacons(1_700_000_000_000);
    const liveBefore = countLiveGlowBeacons(initial);
    expect(liveBefore).toBe(4);

    const { next: afterFirst, created } = publishOwnGlowBeacon(initial, {
      text: '西村阳台起风了',
      status: 'ignited',
      tag: '放空',
      nowMs: 1_700_000_010_000,
    });
    expect(created).not.toBeNull();
    expect(created?.rooftopId).toBe('west-village');
    expect(countLiveGlowBeacons(afterFirst)).toBe(5);

    const { next: afterSecond } = publishOwnGlowBeacon(afterFirst, {
      text: '换一句试试看',
      status: 'pausing',
      hideDistrict: true,
      nowMs: 1_700_000_020_000,
    });
    expect(afterSecond.filter((b) => b.isOwn)).toHaveLength(1);
    expect(afterSecond[0].districtCn).toContain('远方河岸');
  });

  it('prevents duplicate ripples on the same beacon and supports gentle dismiss', () => {
    const initial = createDemoNycBeacons(1_700_000_000_000);
    const target = initial[0];

    const r1 = sendRippleToBeacon(initial, target.id);
    expect(r1.didRipple).toBe(true);
    expect(r1.next[0].ripplesCount).toBe(target.ripplesCount + 1);

    const r2 = sendRippleToBeacon(r1.next, target.id);
    expect(r2.didRipple).toBe(false);
    expect(r2.next[0].ripplesCount).toBe(target.ripplesCount + 1);

    const afterDismiss = dismissGlowBeacon(r2.next, target.id);
    expect(afterDismiss.find((b) => b.id === target.id)).toBeUndefined();
  });
});

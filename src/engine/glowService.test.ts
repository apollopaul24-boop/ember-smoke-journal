import { describe, expect, it } from 'vitest';
import {
  GLOW_MAX_CHAT_LEN,
  acceptStarKnockWithEmoji,
  appendChatMessage,
  createDemoNycBeacons,
  generateDemoPeerReply,
  initiateStarKnock,
  resetBeaconConnection,
  sanitizeChatText,
} from './glowService';

describe('glowService (Emoji Star Handshake & Chat Unlock)', () => {
  it('blocks text chat before mutual emoji handshake completes', () => {
    const beacons = createDemoNycBeacons(1_700_000_000_000);
    const targetId = beacons[0].id;

    // Cannot chat while idle
    const attemptIdle = appendChatMessage(beacons, targetId, 'me', '你好呀');
    expect(attemptIdle.message).toBeNull();

    // Step 1: Send Star + Emoji knock -> pending (still cannot send text!)
    const { next: pending, didKnock } = initiateStarKnock(beacons, targetId, '🌙', 1_700_000_001_000);
    expect(didKnock).toBe(true);
    expect(pending[0].connection.stage).toBe('pending');
    expect(pending[0].connection.myEmoji).toBe('🌙');

    const attemptPending = appendChatMessage(pending, targetId, 'me', '还没回应能发吗');
    expect(attemptPending.message).toBeNull();

    // Step 2: Peer accepts Star and replies with an Emoji -> connected!
    const { next: connected, didConnect } = acceptStarKnockWithEmoji(pending, targetId, '☕', 1_700_000_003_000);
    expect(didConnect).toBe(true);
    expect(connected[0].connection.stage).toBe('connected');
    expect(connected[0].connection.peerEmoji).toBe('☕');

    // Step 3: Text editing & mutual messaging is now unlocked!
    const { next: afterMe, message: meMsg } = appendChatMessage(
      connected,
      targetId,
      'me',
      '河边风大吗？',
      1_700_000_005_000
    );
    expect(meMsg).not.toBeNull();
    expect(afterMe[0].connection.messages).toHaveLength(1);

    const peerReplyText = generateDemoPeerReply(afterMe[0], meMsg!.text);
    const { next: afterPeer, message: peerMsg } = appendChatMessage(
      afterMe,
      targetId,
      'peer',
      peerReplyText,
      1_700_000_007_000
    );
    expect(peerMsg?.sender).toBe('peer');
    expect(afterPeer[0].connection.messages).toHaveLength(2);

    // Resetting connection cleanly returns rooftop to idle with no messages
    const reset = resetBeaconConnection(afterPeer, targetId);
    expect(reset[0].connection.stage).toBe('idle');
    expect(reset[0].connection.messages).toHaveLength(0);
  });

  it('strips URLs and enforces max chat length', () => {
    const long = `看看 https://spam.example.com ${'风'.repeat(120)}`;
    const clean = sanitizeChatText(long);
    expect(clean).not.toContain('http');
    expect(Array.from(clean).length).toBeLessThanOrEqual(GLOW_MAX_CHAT_LEN);
  });
});

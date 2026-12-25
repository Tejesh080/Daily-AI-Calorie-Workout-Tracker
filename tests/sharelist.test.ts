import { beforeEach, describe, expect, it, vi } from 'vitest';

const { toast, shareText } = vi.hoisted(() => ({ toast: vi.fn(), shareText: vi.fn() }));
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return new Proxy(m, { get: (t, k) => (k === 'toast' ? toast : k === 'render' || k === 'save' ? () => {} : t[k as string]) });
});
vi.mock('../src/native', async (orig) => ({ ...(await orig<Record<string, unknown>>()), shareText }));

describe('Send list on Shop', () => {
  beforeEach(async () => {
    toast.mockClear();
    const { setState } = await import('../src/app');
    const { defaultState } = await import('../src/state');
    setState(defaultState());
  });
  it.each([
    ['copied', 'List copied'],
    ['failed', 'Couldn’t copy the list'],
  ])('shows a message when sharing ends %s', async (result, msg) => {
    shareText.mockResolvedValue(result);
    const { sendList } = await import('../src/views/shop');
    await sendList();
    expect(toast.mock.calls.map(([said]) => said)).toEqual([msg]);
  });
  it('stays quiet when the person closes the share sheet', async () => {
    shareText.mockResolvedValue('cancelled');
    const { sendList } = await import('../src/views/shop');
    await sendList();
    expect(toast).not.toHaveBeenCalled();
  });
});

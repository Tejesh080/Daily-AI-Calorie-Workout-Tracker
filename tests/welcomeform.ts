// The form of the welcome for tests that go through it: its boxes as they are drawn, found by name or id, and everything else as if it were not there.
import { vi } from 'vitest';

export interface FakeBox { name: string; id: string; type: string; value: string; dataset: Record<string, string>; closest: () => null; focus: () => void; dispatchEvent: () => boolean }
export function welcomeForm(html: string, heard: (f: HTMLFormElement, b?: HTMLElement) => void) {
  const boxes = new Map<string, FakeBox>(),
    hfi = { hidden: /class="hfi" hidden/.test(html) };
  for (const [tag] of html.matchAll(/<input[^>]*>/g)) {
    const at = (n: string) => tag.match(new RegExp(`\\s${n}="([^"]*)"`))?.[1] ?? '',
      b: FakeBox = { name: at('name'), id: at('id'), type: at('type'), value: at('value'), dataset: {}, closest: () => null, focus: vi.fn(), dispatchEvent: () => (heard(form as never, b as never), true) };
    boxes.set(b.name || b.id, b);
  }
  const form = {
    dataset: { form: 'welcome', step: html.match(/data-step="(\d)"/)![1] } as Record<string, string>,
    asked: [] as string[],
    querySelectorAll: () => [] as never[],
    querySelector: (q: string) => (form.asked.push(q), q === '.hfi' ? hfi : (boxes.get(q.match(/^(?:input)?\[name="?(\w+)"?\]$|^#(\w+)$/)?.slice(1).find(Boolean) ?? '') ?? null)),
    dispatchEvent: () => (heard(form as never), true),
  };
  vi.stubGlobal('FormData', class { get = (k: string) => boxes.get(k)?.value ?? null; }); // prettier-ignore
  const el = { setAttribute: vi.fn(), closest: () => form, dataset: {}, parentElement: { classList: { remove() {} }, querySelectorAll: () => [] as never[] } };
  return { form, el: el as unknown as HTMLElement, hfi, type: (k: string, v: string) => void ((boxes.get(k)!.value = v), boxes.get(k)!.dispatchEvent()), value: (k: string) => boxes.get(k)!.value };
}

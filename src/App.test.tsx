import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StoreProvider } from './store/store';
import App from './App';
import { checkConfig } from './lib/sync';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <StoreProvider>
        <App />
      </StoreProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => localStorage.clear());

describe('app smoke tests', () => {
  it.each([
    ['/', /Dashboard/],
    ['/resources', /Resource library/],
    ['/questions', /Question bank/],
    ['/planner', /Study planner/],
    ['/settings', /Settings & data/],
    ['/resources/new', /Add resource/],
    ['/questions/new', /Add question/],
  ])('renders %s', (path, heading) => {
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
  });

  it('creates an expected resource set as unverified and persists it', () => {
    renderAt('/resources');
    fireEvent.click(screen.getByRole('button', { name: '+ Expected set' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^Create \d+/ }));
    expect(screen.getAllByText('Unverified').length).toBeGreaterThan(0);
    const saved = JSON.parse(localStorage.getItem('vce-study-hub:data:v1')!);
    expect(saved.resources.length).toBeGreaterThan(0);
    expect(saved.resources.every((r: { designClass: string }) => r.designClass === 'unverified')).toBe(true);
  });

  it('navigates between every section without crashing', () => {
    renderAt('/');
    for (const [label, heading] of [
      ['Resources', /Resource library/],
      ['Questions', /Question bank/],
      ['Planner', /Study planner/],
      ['Settings', /Settings & data/],
      ['Dashboard', /Dashboard/],
    ] as const) {
      fireEvent.click(screen.getAllByRole('link', { name: label })[0]);
      expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    }
  });

  it('adds a study task in the planner', () => {
    renderAt('/planner');
    fireEvent.change(screen.getByLabelText('Task title'), { target: { value: 'Galvanic cell practice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Galvanic cell practice')).toBeInTheDocument();
  });
});

describe('cloud config guard', () => {
  it('rejects secret / service_role keys and non-https URLs', () => {
    const svc = 'x.' + btoa(JSON.stringify({ role: 'service_role' })) + '.y';
    const anon = 'x.' + btoa(JSON.stringify({ role: 'anon' })) + '.y';
    expect(checkConfig({ url: 'https://a.supabase.co', anonKey: svc })).toMatch(/service_role/);
    expect(checkConfig({ url: 'https://a.supabase.co', anonKey: 'sb_secret_abc' })).toMatch(/SECRET/);
    expect(checkConfig({ url: 'http://a.supabase.co', anonKey: anon })).toMatch(/https/);
    expect(checkConfig({ url: 'https://a.supabase.co', anonKey: anon })).toBeNull();
    expect(checkConfig({ url: 'https://a.supabase.co', anonKey: 'sb_publishable_abc' })).toBeNull();
  });
});

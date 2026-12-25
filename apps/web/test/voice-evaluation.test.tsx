import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { it, vi, afterEach } from 'vitest';

vi.mock('../app/evaluation', () => ({
  scenarios: [],
  evaluate: () => [
    { id: 'a-english', language: 'English', passed: true, millis: 1 },
    { id: 'b-hindi', language: 'Hindi', passed: false, millis: 2 },
  ],
  summarize: () => ({ total: 2, passed: 1, failed: ['b-hindi'] }),
}));
import VoicePlayground from '../app/voice-playground';

afterEach(cleanup);
it('lists failing scenarios instead of reporting a pass', async () => {
  render(
    <VoicePlayground
      id="a"
      bearer="t"
      assistantId="b"
      version="v"
      profile={{
        name: 'Mira',
        service: 'Studio',
        language: 'English',
        pricePaise: '100',
        minimumPaise: '100',
        escalation: 'clarify',
      }}
      expire={() => undefined}
      reload={() => undefined}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Run baseline scenarios' }));
  await screen.findByText(/Synthetic fixed-profile corpus: 1 of 2 baseline scenarios passed/);
  screen.getByText('Failed: b-hindi');
});

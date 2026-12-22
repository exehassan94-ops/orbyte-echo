import { afterEach, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import ProfileEditor from '../app/profile-editor';

afterEach(cleanup);
const save = vi.fn().mockResolvedValue(true);
const props = { name: 'Studio', editable: true, value: undefined, save };
const edit = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.submit(screen.getByRole('form'));
afterEach(() => {
  save.mockClear();
});

it('saves trimmed fields and allows discarding the next edit', async () => {
  const form = render(<ProfileEditor {...props} />);
  expect(screen.getByDisplayValue('Studio')).toBeTruthy();
  edit('Business name', '  Cedar ');
  edit('Industry', ' Retail ');
  edit('Preferred language', 'Hindi');
  edit('Description', ' Example products ');
  submit();
  expect(save).toHaveBeenCalledWith(
    {
      name: 'Cedar',
      industry: 'Retail',
      language: 'Hindi',
      description: 'Example products',
    },
    '',
  );
  form.rerender(
    <ProfileEditor
      {...props}
      value={{
        name: 'Cedar',
        industry: 'Retail',
        language: 'Hindi',
        description: 'Example products',
      }}
      version="v1"
    />,
  );
  await screen.findByText('Profile saved.');
  edit('Industry', 'Other');
  fireEvent.click(screen.getByText('Discard changes'));
  expect(screen.getByDisplayValue('Retail')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toBe('');
});
it('rejects whitespace, overlong entries and empty descriptions with field focus', () => {
  render(<ProfileEditor {...props} />);
  edit('Business name', '   ');
  submit();
  expect(document.activeElement).toBe(screen.getByLabelText('Business name'));
  edit('Business name', 'Studio');
  edit('Industry', 'a'.repeat(101));
  submit();
  expect(document.activeElement).toBe(screen.getByLabelText('Industry'));
  edit('Industry', 'Retail');
  submit();
  expect(screen.getByRole('alert').textContent).toContain('description');
  expect(save).not.toHaveBeenCalled();
});
it('restricts changes even on a synthetic submission', () => {
  render(
    <ProfileEditor
      {...props}
      editable={false}
      value={{ name: 'Existing', industry: 'Retail', language: 'Hinglish', description: 'Sample' }}
    />,
  );
  expect(screen.getByDisplayValue('Existing').matches(':disabled')).toBe(true);
  expect(screen.queryByText('Save profile')).toBeNull();
  submit();
  expect(save).not.toHaveBeenCalled();
});

it('does not claim success or discard edits when persistence fails', async () => {
  save.mockResolvedValueOnce(false);
  render(<ProfileEditor {...props} />);
  edit('Industry', 'Retail');
  edit('Description', 'Fictional');
  submit();
  await screen.findByRole('button', { name: 'Save profile' });
  expect(screen.queryByText(/Saved for|Profile saved/)).toBeNull();
  expect(screen.getByDisplayValue('Retail')).toBeTruthy();
});

it('refreshes clean fields without advancing a dirty draft to a newer version', async () => {
  const original = { name: 'Studio', industry: 'Retail', language: 'English', description: 'One' };
  const newer = { ...original, description: 'Two' };
  const form = render(<ProfileEditor {...props} value={original} version="v1" />);
  form.rerender(<ProfileEditor {...props} value={newer} version="v2" />);
  expect(screen.getByDisplayValue('Two')).toBeTruthy();
  edit('Description', 'Local edit');
  form.rerender(<ProfileEditor {...props} value={original} version="v3" />);
  save.mockResolvedValueOnce(false);
  submit();
  expect(save).toHaveBeenCalledWith({ ...original, description: 'Local edit' }, 'v2');
  await screen.findByText('Discard changes');
  fireEvent.click(screen.getByText('Discard changes'));
  expect(screen.getByDisplayValue('One')).toBeTruthy();
});

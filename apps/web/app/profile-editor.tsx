'use client';

import { useState, type FormEvent } from 'react';
import './profile-editor.css';

export type BusinessProfile = {
  name: string;
  industry: string;
  language: string;
  description: string;
};
type Props = {
  name: string;
  value: BusinessProfile | undefined;
  save: (profile: BusinessProfile, version: string) => Promise<boolean>;
  busy?: boolean;
  version?: string;
  editable: boolean;
};
const limits = { name: 100, industry: 100, description: 500 };

export default function ProfileEditor({
  name,
  value,
  save,
  editable,
  busy = false,
  version = '',
}: Props) {
  const [baseline, setBaseline] = useState<BusinessProfile>(
    value
      ? {
          name: value.name,
          industry: value.industry,
          description: value.description,
          language: value.language,
        }
      : { name, industry: '', language: 'English', description: '' },
  );
  const [original, setOriginal] = useState(version);
  const [draft, setDraft] = useState(baseline);
  const [saved, setSaved] = useState(false);
  const [invalid, setInvalid] = useState<keyof typeof limits>();
  function update(next: BusinessProfile) {
    setInvalid(undefined);
    setSaved(false);
    setDraft(next);
  }
  function field(key: keyof BusinessProfile) {
    return {
      name: key,
      value: draft[key],
      onChange: (e: FormEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
        update({ ...draft, [key]: e.currentTarget.value }),
      'aria-invalid': invalid === key,
      'aria-describedby': invalid === key ? 'profile-error' : undefined,
    };
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editable || busy) return;
    const next = { ...draft };
    for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
      next[key] = next[key].trim();
      if (!next[key] || next[key].length > limits[key]) {
        setInvalid(key);
        e.currentTarget.querySelector<HTMLElement>(`[name="${key}"]`)?.focus();
        return;
      }
    }
    if (!(await save(next, original))) return;
    setBaseline(next);
    setDraft(next);
    setSaved(true);
  }
  if (saved && original !== version) setOriginal(version);
  return (
    <form
      className="profile-editor"
      aria-label="Business profile"
      method="post"
      onSubmit={submit}
      noValidate
      autoComplete="off"
    >
      <p>Saved details are shared with this workspace. Use fictional details only.</p>
      {!editable && <p>Only owners and administrators can edit this profile.</p>}
      <fieldset disabled={!editable || busy}>
        <label>
          Business name
          <input {...field('name')} required maxLength={limits.name} />
        </label>
        <label>
          Industry
          <input {...field('industry')} required maxLength={limits.industry} />
        </label>
        <label>
          Preferred language
          <select {...field('language')}>
            {['English', 'Hindi', 'Hinglish'].map((language) => (
              <option key={language}>{language}</option>
            ))}
          </select>
        </label>
        <label>
          Description
          <textarea {...field('description')} required rows={5} maxLength={limits.description} />
        </label>
      </fieldset>
      {invalid && (
        <p role="alert" id="profile-error">
          Enter{' '}
          {invalid === 'name'
            ? 'a business name'
            : invalid === 'industry'
              ? 'an industry'
              : 'a description'}{' '}
          of 1–{limits[invalid]} characters.
        </p>
      )}
      {editable && (
        <div>
          <button type="submit" disabled={busy} className="action">
            Save profile
          </button>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => {
              setOriginal(version);
              update(value ?? baseline);
            }}
          >
            Discard changes
          </button>
          <span role="status">{saved && 'Profile saved.'}</span>
        </div>
      )}
    </form>
  );
}

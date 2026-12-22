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
  save: (profile: BusinessProfile) => void;
  editable: boolean;
};
const limits = { name: 100, industry: 100, description: 500 };

export default function ProfileEditor({ name, value, save, editable }: Props) {
  const [baseline, setBaseline] = useState(
    value ?? { name, industry: '', language: 'English', description: '' },
  );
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
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editable) return;
    const next = { ...draft };
    for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
      next[key] = next[key].trim();
      if (!next[key] || next[key].length > limits[key]) {
        setInvalid(key);
        e.currentTarget.querySelector<HTMLElement>(`[name="${key}"]`)?.focus();
        return;
      }
    }
    save(next);
    setBaseline(next);
    setDraft(next);
    setSaved(true);
  }
  return (
    <form
      className="profile-editor"
      aria-label="Business profile"
      method="post"
      onSubmit={submit}
      noValidate
      autoComplete="off"
    >
      <p>Changes stay in this tab until you refresh or sign out. Use fictional details only.</p>
      {!editable && <p>Only owners and administrators can edit this profile.</p>}
      <fieldset disabled={!editable}>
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
          <button type="submit" className="action">
            Save profile
          </button>
          <button type="button" className="secondary" onClick={() => update(baseline)}>
            Discard changes
          </button>
          <span role="status">{saved && 'Saved for this session.'}</span>
        </div>
      )}
    </form>
  );
}

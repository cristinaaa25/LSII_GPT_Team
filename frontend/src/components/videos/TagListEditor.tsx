import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../ui/Icon';
import { msg, renderMessage, type Message } from '../../i18n/messages';

interface Props {
  id: string;
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  maxItems: number;
  maxLength: number;
  placeholder?: string;
  /** Display label of a stored value (e.g. a translated category); the stored values are not changed. */
  formatValue?: (value: string) => string;
}

const asIs = (value: string) => value;

/** Editable list of short labels (tags, categories): add with Enter or the button, remove with ×. */
const TagListEditor: React.FC<Props> = ({
  id,
  label,
  values,
  onChange,
  maxItems,
  maxLength,
  placeholder,
  formatValue = asIs,
}) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [errorMessage, setError] = useState<Message | null>(null);
  const error = renderMessage(errorMessage);

  const addDraft = () => {
    const value = draft.trim();
    if (!value) return;
    const lower = value.toLowerCase();
    // Typing the shown label of a stored value (e.g. "Música" for "Music") is also a duplicate
    if (values.some((v) => v.toLowerCase() === lower || formatValue(v).toLowerCase() === lower)) {
      setError(msg('tagEditor.duplicate', { value }));
      return;
    }
    if (values.length >= maxItems) {
      setError(msg('tagEditor.max', { max: maxItems }));
      return;
    }
    onChange([...values, value]);
    setDraft('');
    setError(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Enter adds the item instead of submitting the surrounding form
    if (e.key === 'Enter') {
      e.preventDefault();
      addDraft();
    }
  };

  return (
    <div className="mb-3">
      <label htmlFor={id} className="form-label">
        {label}
      </label>
      {values.length > 0 && (
        <ul className="list-unstyled d-flex flex-wrap gap-2 mb-2" aria-label={t('tagEditor.list', { label })}>
          {values.map((value, index) => (
            // Imported videos may repeat a tag, so the text alone is not a unique key
            <li
              key={`${index}-${value}`}
              className="badge bg-secondary-subtle text-secondary-emphasis d-flex align-items-center"
            >
              <span>{formatValue(value)}</span>
              <button
                type="button"
                className="btn-close ms-2"
                style={{ fontSize: '0.6rem' }}
                aria-label={t('tagEditor.remove', { value: formatValue(value) })}
                onClick={() => onChange(values.filter((_, i) => i !== index))}
              />
            </li>
          ))}
        </ul>
      )}
      <div className={`pt-input-pill ${error ? 'is-invalid' : ''}`}>
        <input
          id={id}
          type="text"
          className={`form-control ${error ? 'is-invalid' : ''}`}
          value={draft}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
          onKeyDown={handleKeyDown}
        />
        <button type="button" className="btn btn-soft" onClick={addDraft} disabled={!draft.trim()}>
          <Icon name="plus" />
          {t('tagEditor.add')}
        </button>
      </div>
      {error && <div className="invalid-feedback d-block">{error}</div>}
    </div>
  );
};

export default TagListEditor;

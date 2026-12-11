import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import TagListEditor from './TagListEditor';
import { videoService } from '../../services/videoService';
import type { VideoDetail } from '../../types/video';
import { errorMsg, msg, renderMessage, type Message } from '../../i18n/messages';
import { translateCategory } from '../../i18n/labels';
import Icon from '../ui/Icon';

// Same limits as the backend VideoUpdateRequestDto
const TITLE_MAX = 255;
const DESCRIPTION_MAX = 5000;
const TAGS_MAX = 20;
const TAG_LENGTH_MAX = 50;
const CATEGORIES_MAX = 5;
const CATEGORY_LENGTH_MAX = 100;

interface Props {
  video: VideoDetail & { id: number };
  onSaved: (updated: VideoDetail) => void;
  onCancel: () => void;
}

// Known 400 messages (title too long, too many tags...) name the field; 403 explains who can edit
const errorMessage = (err: unknown): Message =>
  errorMsg(err, 'videoEdit.failed', { byStatus: { 403: 'videoEdit.forbidden' } });

const VideoEditForm: React.FC<Props> = ({ video, onSaved, onCancel }) => {
  const { t } = useTranslation();
  const [title, setTitle] = useState(video.title);
  const [description, setDescription] = useState(video.description ?? '');
  const [tags, setTags] = useState<string[]>(video.tags ?? []);
  const [categories, setCategories] = useState<string[]>(video.categories ?? []);
  const [validationMessage, setValidationError] = useState<Message | null>(null);
  const validationError = renderMessage(validationMessage);
  const [serverMessage, setServerError] = useState<Message | null>(null);
  const serverError = renderMessage(serverMessage);
  const [saving, setSaving] = useState(false);

  const validate = (): Message | null => {
    if (!title.trim()) return msg('videoEdit.titleRequired');
    if (!description.trim()) return msg('videoEdit.descriptionRequired');
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validate();
    setValidationError(problem);
    if (problem) return;

    setSaving(true);
    setServerError(null);
    try {
      const updated = await videoService.updateVideo(video.id, {
        title: title.trim(),
        description: description.trim(),
        tags,
        categories,
      });
      onSaved(updated);
    } catch (err: unknown) {
      setServerError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <form className="card p-3 mb-4 text-start" onSubmit={handleSubmit} aria-label={t('videoEdit.formLabel')} noValidate>
      <h2 className="h5 mb-3">{t('videoEdit.title')}</h2>

      {serverError && (
        <div className="alert alert-danger" role="alert">
          {serverError}
        </div>
      )}
      {validationError && (
        <div className="alert alert-warning" role="alert">
          {validationError}
        </div>
      )}

      <div className="mb-3">
        <label htmlFor="edit-title" className="form-label">
          {t('videoEdit.videoTitle')}
        </label>
        <input
          id="edit-title"
          type="text"
          className="form-control"
          value={title}
          maxLength={TITLE_MAX}
          required
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="mb-3">
        <label htmlFor="edit-description" className="form-label">
          {t('videoEdit.description')}
        </label>
        <textarea
          id="edit-description"
          className="form-control"
          rows={4}
          value={description}
          maxLength={DESCRIPTION_MAX}
          required
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      <TagListEditor
        id="edit-tags"
        label={t('videoEdit.tags')}
        values={tags}
        onChange={setTags}
        maxItems={TAGS_MAX}
        maxLength={TAG_LENGTH_MAX}
        placeholder={t('videoEdit.addTag')}
      />

      <TagListEditor
        id="edit-categories"
        label={t('videoEdit.categories')}
        values={categories}
        onChange={setCategories}
        maxItems={CATEGORIES_MAX}
        maxLength={CATEGORY_LENGTH_MAX}
        placeholder={t('videoEdit.addCategory')}
        formatValue={translateCategory}
      />

      <div className="d-flex gap-2 justify-content-end">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={saving}>
          {t('videoEdit.cancel')}
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <Icon name="check" />
          {saving ? t('videoEdit.saving') : t('videoEdit.save')}
        </button>
      </div>
    </form>
  );
};

export default VideoEditForm;

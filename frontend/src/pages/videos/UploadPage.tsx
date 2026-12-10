import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { videoService } from '../../services/videoService';
import Icon from '../../components/ui/Icon';
import { errorMsg, msg, renderMessage, type Message } from '../../i18n/messages';
import { translateCategory } from '../../i18n/labels';

const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100MB

/** Values sent to the backend; only their labels are translated. */
const CATEGORIES = ['Gaming', 'Music', 'Education', 'Entertainment', 'Sports', 'News', 'Technology', 'Other'];

// Untranslated messages: translated at render so they follow language changes
interface FormErrors {
  file?: Message;
  title?: Message;
  description?: Message;
  thumbnail?: Message;
}

export const UploadPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [category, setCategory] = useState('');
  const [thumbnail, setThumbnail] = useState<File | null>(null);

  const [errors, setErrors] = useState<FormErrors>({});
  const [serverErrorMessage, setServerError] = useState<Message | null>(null);
  const serverError = renderMessage(serverErrorMessage);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    if (errors.file) {
      setErrors((prev) => ({ ...prev, file: undefined }));
    }
  };

  const handleThumbnailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setThumbnail(selected);
    if (errors.thumbnail) {
      setErrors((prev) => ({ ...prev, thumbnail: undefined }));
    }
  };

  const validate = (): boolean => {
    const newErrors: FormErrors = {};

    if (!file) {
      newErrors.file = msg('upload.errors.fileRequired');
    } else {
      const isMp4Type = file.type === 'video/mp4';
      const isMp4Ext = file.name.toLowerCase().endsWith('.mp4');
      if (!isMp4Type && !isMp4Ext) {
        newErrors.file = msg('upload.errors.fileType');
      } else if (file.size > MAX_FILE_SIZE_BYTES) {
        newErrors.file = msg('upload.errors.fileSize');
      }
    }

    if (!title.trim()) {
      newErrors.title = msg('upload.errors.titleRequired');
    } else if (title.trim().length > 255) {
      newErrors.title = msg('upload.errors.titleTooLong');
    }

    if (!description.trim()) {
      newErrors.description = msg('upload.errors.descriptionRequired');
    }

    if (thumbnail) {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(thumbnail.type)) {
        newErrors.thumbnail = msg('upload.errors.thumbnailType');
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);

    if (!validate() || !file) {
      return;
    }

    setUploading(true);
    setUploadProgress(0);

    try {
      const createdVideo = await videoService.uploadVideo(
        {
          file,
          title,
          description,
          tags,
          category,
          thumbnail,
        },
        (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setUploadProgress(percent);
          }
        }
      );

      navigate(`/videos/${createdVideo.id}`);
    } catch (err: unknown) {
      setUploading(false);
      // Known 400/413 messages (invalid file type, title too long, file too big...) name the field to fix
      setServerError(errorMsg(err, 'upload.failed'));
    }
  };

  return (
    <div className="row justify-content-center">
      <div className="col-12 col-md-8 col-lg-6">
        <div className="card shadow-sm">
          <div className="card-body p-4">
            <h1 className="h3 mb-4">{t('upload.title')}</h1>

            {serverError && (
              <div className="alert alert-danger" role="alert">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="mb-3">
                <label htmlFor="video-file" className="form-label">
                  {t('upload.videoFile')} <span className="text-danger">*</span>
                </label>
                <input
                  type="file"
                  id="video-file"
                  aria-label={t('upload.videoFile')}
                  accept="video/mp4"
                  className={`form-control ${errors.file ? 'is-invalid' : ''}`}
                  onChange={handleFileChange}
                  disabled={uploading}
                />
                <div className="form-text">{t('upload.videoFileHelp')}</div>
                {errors.file && <div className="invalid-feedback d-block">{renderMessage(errors.file)}</div>}
              </div>

              <div className="mb-3">
                <label htmlFor="title" className="form-label">
                  {t('upload.videoTitle')} <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  id="title"
                  aria-label={t('upload.videoTitle')}
                  className={`form-control ${errors.title ? 'is-invalid' : ''}`}
                  placeholder={t('upload.titlePlaceholder')}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
                  }}
                  disabled={uploading}
                />
                {errors.title && <div className="invalid-feedback d-block">{renderMessage(errors.title)}</div>}
              </div>

              <div className="mb-3">
                <label htmlFor="description" className="form-label">
                  {t('upload.description')} <span className="text-danger">*</span>
                </label>
                <textarea
                  id="description"
                  aria-label={t('upload.description')}
                  rows={4}
                  className={`form-control ${errors.description ? 'is-invalid' : ''}`}
                  placeholder={t('upload.descriptionPlaceholder')}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
                  }}
                  disabled={uploading}
                />
                {errors.description && (
                  <div className="invalid-feedback d-block">{renderMessage(errors.description)}</div>
                )}
              </div>

              <div className="mb-3">
                <label htmlFor="tags" className="form-label">
                  {t('upload.tags')}
                </label>
                <input
                  type="text"
                  id="tags"
                  aria-label={t('upload.tags')}
                  className="form-control"
                  placeholder={t('upload.tagsPlaceholder')}
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  disabled={uploading}
                />
              </div>

              <div className="mb-3">
                <label htmlFor="category" className="form-label">
                  {t('upload.category')}
                </label>
                <select
                  id="category"
                  aria-label={t('upload.category')}
                  className="form-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={uploading}
                >
                  <option value="">{t('upload.selectCategory')}</option>
                  {CATEGORIES.map((value) => (
                    <option key={value} value={value}>
                      {translateCategory(value)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mb-4">
                <label htmlFor="thumbnail-file" className="form-label">
                  {t('upload.thumbnailLabel')}
                </label>
                <input
                  type="file"
                  id="thumbnail-file"
                  aria-label={t('upload.thumbnail')}
                  accept="image/png,image/jpeg,image/webp"
                  className={`form-control ${errors.thumbnail ? 'is-invalid' : ''}`}
                  onChange={handleThumbnailChange}
                  disabled={uploading}
                />
                <div className="form-text">{t('upload.thumbnailHelp')}</div>
                {errors.thumbnail && <div className="invalid-feedback d-block">{renderMessage(errors.thumbnail)}</div>}
              </div>

              {uploading && (
                <div
                  className="progress mb-3"
                  role="progressbar"
                  aria-label={t('upload.progress')}
                  aria-valuenow={uploadProgress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="progress-bar progress-bar-striped progress-bar-animated"
                    style={{ width: `${uploadProgress}%` }}
                  >
                    {uploadProgress}%
                  </div>
                </div>
              )}

              <div className="d-flex align-items-center gap-2">
                <button type="submit" className="btn btn-primary" disabled={uploading}>
                  {uploading ? (
                    <>
                      <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                      {t('upload.uploading')}
                    </>
                  ) : (
                    <>
                      <Icon name="upload" />
                      {t('upload.submit')}
                    </>
                  )}
                </button>
                <Link to="/" className="btn btn-ghost" tabIndex={uploading ? -1 : 0}>
                  {t('upload.cancel')}
                </Link>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UploadPage;

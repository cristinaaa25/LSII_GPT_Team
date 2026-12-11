import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import Avatar from '../../components/ui/Avatar';
import { userService } from '../../services/userService';
import { resolveAvatarUrl } from '../../utils/format';
import Icon from '../../components/ui/Icon';
import { errorMsg, msg, renderMessage, type Message } from '../../i18n/messages';

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const ALLOWED_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];
const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2MB

export const ProfilePage: React.FC = () => {
  const { t } = useTranslation();
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [description, setDescription] = useState(user?.description ?? '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const [profileErrorMessage, setProfileError] = useState<Message | null>(null);

  const profileError = renderMessage(profileErrorMessage);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [avatarErrorMessage, setAvatarError] = useState<Message | null>(null);

  const avatarError = renderMessage(avatarErrorMessage);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName ?? '');
      setDescription(user.description ?? '');
    }
  }, [user]);

  if (!user) {
    return null;
  }

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);

    if (displayName.length > 100) {
      setProfileError(msg('profile.errors.displayNameTooLong'));
      return;
    }
    if (description.length > 2000) {
      setProfileError(msg('profile.errors.descriptionTooLong'));
      return;
    }

    setIsSavingProfile(true);
    try {
      const updated = await userService.updateMyProfile({
        displayName: displayName.trim(),
        description: description.trim(),
      });
      if (updateUser) {
        updateUser(updated);
      }
      showToast(t('profile.updated'));
    } catch (err: unknown) {
      setProfileError(errorMsg(err, 'profile.errors.update'));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAvatarError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      setAvatarPreview(null);
      return;
    }

    const extMatch = ALLOWED_EXTS.some((ext) => file.name.toLowerCase().endsWith(ext));
    const typeMatch = ALLOWED_TYPES.includes(file.type.toLowerCase());
    if (!extMatch && !typeMatch) {
      setAvatarError(msg('profile.errors.imageType'));
      e.target.value = '';
      setSelectedFile(null);
      setAvatarPreview(null);
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setAvatarError(msg('profile.errors.imageSize'));
      e.target.value = '';
      setSelectedFile(null);
      setAvatarPreview(null);
      return;
    }

    setSelectedFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleAvatarUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setAvatarError(msg('profile.errors.noFile'));
      return;
    }

    setIsUploadingAvatar(true);
    setAvatarError(null);

    try {
      const updated = await userService.uploadAvatar(selectedFile);
      if (updateUser) {
        updateUser(updated);
      }
      showToast(t('profile.avatarUpdated'));
      setSelectedFile(null);
      setAvatarPreview(null);
    } catch (err: unknown) {
      // Known 400 messages (invalid image, too big) become translated texts
      setAvatarError(errorMsg(err, 'profile.errors.avatar'));
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const currentAvatarUrl = avatarPreview || resolveAvatarUrl(user.avatarUrl);

  return (
    <div className="container py-4" style={{ maxWidth: '720px' }}>
      <div className="d-flex justify-content-between align-items-center mb-4 border-bottom pb-3">
        <div>
          <h1 className="h3 mb-1">{t('profile.title')}</h1>
          <p className="text-body-secondary mb-0">{t('profile.subtitle')}</p>
        </div>
        <Link to={`/users/${encodeURIComponent(user.username)}`} className="btn btn-soft">
          {t('profile.viewPublic')}
        </Link>
      </div>

      {/* Account Info (Read-only) */}
      <section className="card mb-4 shadow-sm" aria-label={t('profile.accountDetails')}>
        <div className="card-body">
          <h2 className="card-title h5 mb-3">{t('profile.accountInfo')}</h2>
          <div className="row g-3">
            <div className="col-sm-6">
              <label htmlFor="account-username" className="form-label text-body-secondary small mb-1">
                {t('profile.username')}
              </label>
              <input
                id="account-username"
                type="text"
                className="form-control"
                value={user.username}
                disabled
                readOnly
              />
            </div>
            <div className="col-sm-6">
              <label htmlFor="account-email" className="form-label text-body-secondary small mb-1">
                {t('profile.email')}
              </label>
              <input id="account-email" type="email" className="form-control" value={user.email} disabled readOnly />
            </div>
          </div>
        </div>
      </section>

      {/* Avatar Upload */}
      <section className="card mb-4 shadow-sm" aria-label={t('profile.avatarSettings')}>
        <div className="card-body">
          <h2 className="card-title h5 mb-3">{t('profile.avatar')}</h2>

          {avatarError && (
            <div className="alert alert-danger py-2" role="alert">
              {avatarError}
            </div>
          )}

          <div className="d-flex align-items-center gap-3 mb-3">
            <Avatar src={currentAvatarUrl} name={user.username} size={80} className="border" />
            <div className="text-body-secondary small">{t('profile.avatarHelp')}</div>
          </div>

          <form onSubmit={handleAvatarUpload} className="d-flex flex-column flex-sm-row gap-2">
            <input
              type="file"
              className="form-control flex-grow-1"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              aria-label={t('profile.chooseAvatar')}
            />
            <button type="submit" className="btn btn-soft" disabled={!selectedFile || isUploadingAvatar}>
              <Icon name="upload" />
              {isUploadingAvatar ? t('profile.uploading') : t('profile.uploadAvatar')}
            </button>
          </form>
        </div>
      </section>

      {/* Edit Profile Form */}
      <section className="card shadow-sm" aria-label={t('profile.profileDetails')}>
        <div className="card-body">
          <h2 className="card-title h5 mb-3">{t('profile.profileDetailsTitle')}</h2>

          {profileError && (
            <div className="alert alert-danger py-2" role="alert">
              {profileError}
            </div>
          )}

          <form onSubmit={handleProfileSubmit}>
            <div className="mb-3">
              <label htmlFor="displayName" className="form-label">
                {t('profile.displayName')}
              </label>
              <input
                id="displayName"
                type="text"
                className="form-control"
                value={displayName}
                maxLength={100}
                placeholder={t('profile.displayNamePlaceholder')}
                onChange={(e) => setDisplayName(e.target.value)}
              />
              <div className="form-text">{t('profile.characters', { count: displayName.length, max: 100 })}</div>
            </div>

            <div className="mb-3">
              <label htmlFor="description" className="form-label">
                {t('profile.description')}
              </label>
              <textarea
                id="description"
                className="form-control"
                rows={4}
                maxLength={2000}
                placeholder={t('profile.descriptionPlaceholder')}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <div className="form-text">{t('profile.characters', { count: description.length, max: 2000 })}</div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={isSavingProfile}>
              {isSavingProfile ? t('profile.saving') : t('profile.save')}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
};

export default ProfilePage;

import i18n from './index';
import { translateError, type TranslateErrorOptions } from './errors';

/**
 * A message kept in state untranslated: a translation key, or a failed request with its fallback key. It is
 * translated when rendered ({@link renderMessage}), so a message already on screen follows language changes.
 * The component (or hook) must re-render on language changes, i.e. call `useTranslation()`.
 */
export type Message =
  | { readonly key: string; readonly params?: Record<string, unknown> }
  | { readonly error: unknown; readonly fallbackKey: string; readonly options?: TranslateErrorOptions };

/** Message for a translation key, e.g. `msg('tagEditor.max', { max: 10 })`. */
export const msg = (key: string, params?: Record<string, unknown>): Message => ({ key, params });

/** Message for a failed request, translated like {@link translateError}. */
export const errorMsg = (error: unknown, fallbackKey: string, options?: TranslateErrorOptions): Message => ({
  error,
  fallbackKey,
  options,
});

/** Translates a stored message in the current language; no message gives null. */
export function renderMessage(message: Message | null | undefined): string | null {
  if (!message) return null;
  if ('key' in message) return i18n.t(message.key, message.params);
  return translateError(message.error, message.fallbackKey, message.options);
}

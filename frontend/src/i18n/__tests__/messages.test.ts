import i18n from '..';
import { errorMsg, msg, renderMessage } from '../messages';

describe('messages', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('renders nothing for no message', () => {
    expect(renderMessage(null)).toBeNull();
    expect(renderMessage(undefined)).toBeNull();
  });

  it('translates a key with params in the language active when it is rendered', async () => {
    const message = msg('errors.field.tooManyTags', { max: 10 });
    expect(renderMessage(message)).toBe('A video can have at most 10 tags.');

    await i18n.changeLanguage('es');
    expect(renderMessage(message)).toBe('Un vídeo puede tener como máximo 10 etiquetas.');
  });

  it('translates a failed request like translateError, also after a language change', async () => {
    const message = errorMsg({ response: { status: 404, data: {} } }, 'errors.load.categories');
    expect(renderMessage(message)).toBe('We could not find what you are looking for.');

    await i18n.changeLanguage('es');
    expect(renderMessage(message)).toBe('No hemos encontrado lo que buscas.');
    expect(renderMessage(errorMsg(new Error('offline'), 'errors.load.categories'))).toBe(
      'No se han podido cargar las categorías'
    );
  });
});

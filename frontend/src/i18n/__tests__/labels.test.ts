import i18n from '..';
import { categoryKey, labelSlug, translateCategory } from '../labels';

describe('labels', () => {
  describe('labelSlug', () => {
    it.each([
      ['Music', 'music'],
      ['  Science & Technology ', 'science-technology'],
      ['HOWTO   &  style', 'howto-style'],
      ['Música', 'musica'],
      ['a.b:c', 'a-b-c'],
      ['---', ''],
      ['', ''],
    ])('%j -> %j', (value, slug) => {
      expect(labelSlug(value)).toBe(slug);
    });

    it('gives an empty slug for non-string values', () => {
      expect(labelSlug(undefined)).toBe('');
      expect(labelSlug(42)).toBe('');
    });
  });

  describe('categoryKey', () => {
    it('maps known categories to their key whatever the case and spacing', () => {
      expect(categoryKey('People & Blogs')).toBe('categories.people-blogs');
      expect(categoryKey('people  &  BLOGS')).toBe('categories.people-blogs');
    });

    it('has no key for user-defined categories or inherited object properties', () => {
      expect(categoryKey('Documentary')).toBeNull();
      expect(categoryKey('constructor')).toBeNull();
      expect(categoryKey('__proto__')).toBeNull();
      expect(categoryKey('')).toBeNull();
      expect(categoryKey(null)).toBeNull();
    });
  });

  describe('translateCategory', () => {
    it.each([
      ['en', 'Music', 'Music'],
      ['es', 'Music', 'Música'],
      ['ca', 'Music', 'Música'],
      ['en', 'science & technology', 'Science & Technology'],
      ['es', 'Science & Technology', 'Ciencia y tecnología'],
      ['ca', 'Science & Technology', 'Ciència i tecnologia'],
      ['es', 'Gaming', 'Videojuegos'],
      ['ca', 'Other', 'Altres'],
    ])('in %s translates %j to %j', async (language, name, label) => {
      await i18n.changeLanguage(language);
      expect(translateCategory(name)).toBe(label);
    });

    it.each(['Documentary', 'my.category:with.separators', 'constructor', '¿?', ''])(
      'returns %j unchanged when there is no translation',
      async (name) => {
        await i18n.changeLanguage('es');
        expect(translateCategory(name)).toBe(name);
      }
    );
  });
});

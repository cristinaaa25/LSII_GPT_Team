import ca from '../../locales/ca.json';
import en from '../../locales/en.json';
import es from '../../locales/es.json';

type Tree = { [key: string]: string | Tree };

/** "a.b.c" -> value, for every leaf of a locale file. */
const flatten = (tree: Tree, prefix = ''): Record<string, string> =>
  Object.entries(tree).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string' ? { ...acc, [path]: value } : { ...acc, ...flatten(value, path) };
  }, {});

const placeholders = (text: string) => (text.match(/{{\s*\w+\s*}}/g) ?? []).map((p) => p.replace(/\s/g, '')).sort();

const locales = { en: flatten(en as Tree), es: flatten(es as Tree), ca: flatten(ca as Tree) };
const englishKeys = Object.keys(locales.en).sort();

describe('locale files', () => {
  it('have translations', () => {
    expect(englishKeys.length).toBeGreaterThan(100);
  });

  it.each(['es', 'ca'] as const)('%s has exactly the same keys as en', (language) => {
    expect(Object.keys(locales[language]).sort()).toEqual(englishKeys);
  });

  it.each(['en', 'es', 'ca'] as const)('%s has no empty texts', (language) => {
    const empty = Object.entries(locales[language]).filter(([, text]) => !text.trim());
    expect(empty).toEqual([]);
  });

  it.each(['es', 'ca'] as const)('%s uses the same {{placeholders}} as en', (language) => {
    const mismatched = englishKeys.filter(
      (key) => placeholders(locales[language][key]).join() !== placeholders(locales.en[key]).join()
    );
    expect(mismatched).toEqual([]);
  });

  it('defines both plural forms together', () => {
    const singular = englishKeys.filter((key) => key.endsWith('_one'));
    expect(singular.length).toBeGreaterThan(0);
    singular.forEach((key) => expect(englishKeys).toContain(key.replace(/_one$/, '_other')));
  });
});

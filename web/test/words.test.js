import { describe, expect, it } from 'vitest';
import { groupObjects } from '../src/bouquet/groups.js';
import { cardTitle, describeGroup, plural } from '../src/bouquet/words.js';

/** Objects as buildBouquet makes them, for one group of `count`. */
function group(o, count = 1) {
  const objects = Array.from({ length: count }, (_, i) => ({ obj: i + 1, anchor: [0, 0, 0], ...o }));
  return { group: groupObjects(objects)[0], objects };
}
const tulip = { kind: 'flower', id: 'tulip', name: 'Tulip', colorId: 'yellow', colorMeaning: 'Cheerful thoughts', meaning: 'Perfect love', scientificName: 'Tulipa gesneriana' };
const daisy = { kind: 'flower', id: 'daisy', name: 'Daisy', colorId: 'white', colorMeaning: 'Innocence', meaning: 'Innocence' };
const peony = { kind: 'flower', id: 'peony', name: 'Peony', colorId: 'blush', meaning: 'Bashfulness' };
const lavender = { kind: 'flower', id: 'lavender', name: 'Lavender', colorId: 'purple', meaning: 'Devotion' };
const ranunculus = { kind: 'flower', id: 'ranunculus', name: 'Ranunculus', colorId: 'coral', meaning: 'Radiant charm' };
const babysBreath = { kind: 'filler', id: 'babys-breath', name: "Baby's breath", meaning: 'Everlasting love' };
const fern = { kind: 'greenery', id: 'fern', name: 'Fern', meaning: 'Fascination' };
const ruscus = { kind: 'greenery', id: 'ruscus', name: 'Ruscus', meaning: 'Thoughtfulness' };
const waxflower = { kind: 'filler', id: 'waxflower', name: 'Waxflower', meaning: 'Lasting success' };
const statice = { kind: 'filler', id: 'statice', name: 'Statice', meaning: 'Remembrance' };
const jasmine = { kind: 'trailing', id: 'jasmine', name: 'Jasmine vine', meaning: 'Amiability' };

const describe1 = (o, count) => {
  const { group: g, objects } = group(o, count);
  return describeGroup(g, objects);
};

describe('plural', () => {
  it('pluralises the way the flowers are counted', () => {
    expect(['rose', 'daisy', 'lily', 'peony', 'fern', 'jasmine vine'].map((n) => plural(n, 2)))
      .toEqual(['roses', 'daisies', 'lilies', 'peonies', 'ferns', 'jasmine vines']);
  });
  it('leaves names that do not change alone', () => {
    expect(['ranunculus', 'lavender', "baby's breath", 'eucalyptus', 'ivy', 'hanging amaranthus'].map((n) => plural(n, 3)))
      .toEqual(['ranunculus', 'lavender', "baby's breath", 'eucalyptus', 'ivy', 'hanging amaranthus']);
  });
  it('keeps one as it is', () => {
    expect(plural('daisy', 1)).toBe('daisy');
  });
});

describe('describeGroup', () => {
  it('counts the flowers in its title', () => {
    expect(describe1(tulip, 3).title).toBe('3 yellow tulips');
    expect(describe1(tulip, 1).title).toBe('1 yellow tulip');
    expect(describe1(daisy, 2).title).toBe('2 white daisies');
    expect(describe1(ranunculus, 2).title).toBe('2 coral ranunculus');
    expect(describe1(babysBreath, 4).title).toBe("4 baby's breath");
    expect(describe1(fern, 2).title).toBe('2 ferns');
    expect(describe1(jasmine, 3).title).toBe('3 jasmine vines');
  });

  it("says the colour's meaning, then the flower's in general", () => {
    expect(describe1(tulip, 3).sentence)
      .toBe('Yellow tulips signify cheerful thoughts. Tulips in general represent perfect love.');
  });

  it('does not repeat a meaning the colour shares with the flower', () => {
    expect(describe1(daisy, 2).sentence).toBe('White daisies signify innocence.');
  });

  it("uses the flower's meaning when the colour has none", () => {
    expect(describe1(peony, 2).sentence).toBe('Peonies signify bashfulness.');
    expect(describe1(ranunculus, 1).sentence).toBe('Ranunculus signify radiant charm.');
  });

  it('agrees the verb with names that do not take an s', () => {
    expect(describe1(lavender, 3).sentence).toBe('Lavender signifies devotion.');
    expect(describe1(babysBreath, 4).sentence).toBe("Baby's breath signifies everlasting love.");
  });

  it('names cherry blossoms by their colour and gives their meaning', () => {
    const cherry = { kind: 'flower', id: 'cherry-blossom', name: 'Cherry blossom', colorId: 'deep pink', meaning: 'The beauty of fleeting moments' };
    expect(describe1(cherry, 3)).toEqual({ title: '3 deep pink cherry blossoms', sentence: 'Cherry blossoms signify the beauty of fleeting moments.' });
  });

  it('describes greenery and vines too', () => {
    expect(describe1(fern, 2).sentence).toBe('Ferns signify fascination.');
    expect(describe1(jasmine, 3).sentence).toBe('Jasmine vines signify amiability.');
  });
});

describe('cardTitle', () => {
  it('names the sender, or says it is for you', () => {
    expect(cardTitle('Sam')).toBe('A bouquet from Sam');
    expect(cardTitle()).toBe('A bouquet for you');
    expect(cardTitle('')).toBe('A bouquet for you');
  });
});

describe('new extras', () => {
  it('treats ruscus as the same for one and many', () => {
    expect(describe1(ruscus, 5)).toEqual({ title: '5 ruscus', sentence: 'Ruscus signifies thoughtfulness.' });
  });
  it('treats statice as the same for one and many', () => {
    expect(describe1(statice, 3)).toEqual({ title: '3 statice', sentence: 'Statice signifies remembrance.' });
  });
  it('names waxflowers', () => {
    expect(describe1(waxflower, 3)).toEqual({ title: '3 waxflowers', sentence: 'Waxflowers signify lasting success.' });
  });
});

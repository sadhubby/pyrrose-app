// Words for a bouquet's flowers: plurals, and what a tapped group means in
// a sentence ("Yellow tulips signify cheerful thoughts. Tulips in general
// represent perfect love."). DOM-free.

/** Names that are the same for one and many, and take a singular verb. */
const MASS = new Set(['lavender', "baby's breath", 'eucalyptus', 'ivy', 'hanging amaranthus', 'ruscus', 'statice']);
/** Names that are the same for one and many but take a plural verb. */
const SAME = new Set(['ranunculus']);

/** The reveal card's words, also the page title and the shared picture's title. */
export const cardTitle = (from) => (from ? `A bouquet from ${from}` : 'A bouquet for you');

const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * A lower-case name for `count` of them: roses, daisies; ranunculus,
 * lavender and baby's breath don't change.
 * @param {string} name lower case
 * @param {number} count
 */
export function plural(name, count) {
  if (count === 1 || MASS.has(name) || SAME.has(name)) return name;
  return /[^aeiou]y$/.test(name) ? `${name.slice(0, -1)}ies` : `${name}s`;
}

/**
 * The strip's words for a tapped group.
 * @param {import('./groups.js').LabelGroup} group
 * @param {{ obj: number, name: string, meaning?: string, colorMeaning?: string }[]} objects from buildBouquet
 * @returns {{ title: string, sentence: string }} "3 yellow tulips", and its meaning as sentences
 */
export function describeGroup(group, objects) {
  const first = objects.find((o) => o.obj === group.objs[0]);
  const base = (first?.name ?? group.name).toLowerCase();
  const count = group.objs.length;
  const colour = group.colorId ? `${group.colorId} ` : '';
  const title = `${count} ${colour}${plural(base, count)}`;

  const many = plural(base, 2);
  // "Baby's breath signifies", "Tulips signify".
  const single = MASS.has(base);
  const signify = single ? 'signifies' : 'signify';
  const represent = single ? 'represents' : 'represent';
  const general = first?.meaning ?? '';
  const sentences = [];
  if (group.colorMeaning) {
    sentences.push(`${capitalise(colour + many)} ${signify} ${lowerFirst(group.colorMeaning)}.`);
    // The flower's own meaning, unless the colour says the same thing.
    if (general && general.toLowerCase() !== group.colorMeaning.toLowerCase()) {
      sentences.push(`${capitalise(many)} in general ${represent} ${lowerFirst(general)}.`);
    }
  } else if (general) {
    sentences.push(`${capitalise(many)} ${signify} ${lowerFirst(general)}.`);
  }
  return { title, sentence: sentences.join(' ') };
}

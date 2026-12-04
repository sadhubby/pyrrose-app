// Label groups: one per entry in the bouquet (a flower and colour, or a
// filler, greenery or vine id). Every stem of the entry is a member, so
// one label stands for all seven red roses and the highlight shows where
// they are. Wrap, ribbon and accents carry no meaning and get no group.
// Contract: docs/architecture/bouquet-labels.md.

export const LABELLED_KINDS = Object.freeze(['flower', 'filler', 'greenery', 'trailing']);

/**
 * @typedef {object} LabelGroup
 * @property {number} index      position in the list; phone markers show index + 1
 * @property {string} key        `kind|id|colorId`
 * @property {string} kind
 * @property {string} id
 * @property {string} [colorId]
 * @property {string} name       colour first: "Red rose", "Baby's breath"
 * @property {string} meaning    the colour's meaning when it has one, else the flower's
 * @property {string} [scientificName]
 * @property {string} [colorMeaning]
 * @property {number[]} objs     member object ids
 * @property {number[][]} anchors member anchors (world), same order as objs
 */

const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * @param {import('./build.js').BouquetObject[]} objects
 * @returns {LabelGroup[]} in entry order
 */
export function groupObjects(objects) {
  /** @type {Map<string, LabelGroup>} */
  const groups = new Map();
  for (const o of objects) {
    if (!LABELLED_KINDS.includes(o.kind)) continue;
    const key = `${o.kind}|${o.id}|${o.colorId ?? ''}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        index: groups.size,
        key,
        kind: o.kind,
        id: o.id,
        ...(o.colorId && { colorId: o.colorId }),
        name: o.colorId ? `${capitalise(o.colorId)} ${o.name.toLowerCase()}` : o.name,
        meaning: o.colorMeaning ?? o.meaning ?? '',
        ...(o.scientificName && { scientificName: o.scientificName }),
        ...(o.colorMeaning && { colorMeaning: o.colorMeaning }),
        objs: [],
        anchors: [],
      };
      groups.set(key, g);
    }
    g.objs.push(o.obj);
    g.anchors.push(o.anchor);
  }
  return [...groups.values()];
}

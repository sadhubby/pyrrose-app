// Sample bouquets for the lab, the bench and the bouquet snapshot tests.
// Each must pass validateBouquet.

export const PRESETS = [
  {
    id: 'classic',
    name: 'Classic red',
    bouquet: {
      seed: 48213,
      shape: 'round',
      stems: [{ flower: 'rose', color: 'red', count: 7 }],
      filler: [{ id: 'babys-breath', count: 6 }],
      greenery: [{ id: 'eucalyptus', count: 5 }],
      wrap: { id: 'kraft' },
      ribbon: { id: 'satin', style: 'bow' },
    },
  },
  {
    id: 'spring',
    name: 'Spring posy',
    bouquet: {
      seed: 1207,
      shape: 'posy',
      stems: [{ flower: 'tulip', color: 'yellow', count: 5 }, { flower: 'tulip', color: 'purple', count: 4 }],
      greenery: [{ id: 'fern', count: 4 }],
      wrap: { id: 'tissue' },
      ribbon: { id: 'twine', style: 'bow' },
    },
  },
  {
    id: 'sunny',
    name: 'Sunny posy',
    bouquet: {
      seed: 7331,
      shape: 'posy',
      stems: [{ flower: 'sunflower', color: 'golden', count: 3 }, { flower: 'daisy', color: 'white', count: 7 }],
      filler: [{ id: 'babys-breath', count: 3 }],
      greenery: [{ id: 'fern', count: 4 }],
      wrap: { id: 'tissue' },
      ribbon: { id: 'twine', style: 'bow' },
    },
  },
  {
    id: 'garden',
    name: 'Peony garden',
    bouquet: {
      seed: 5150,
      shape: 'round',
      stems: [
        { flower: 'peony', color: 'blush', count: 3 },
        { flower: 'ranunculus', color: 'coral', count: 5 },
        { flower: 'ranunculus', color: 'pink', count: 4 },
      ],
      filler: [{ id: 'babys-breath', count: 5 }],
      greenery: [{ id: 'eucalyptus', count: 5 }],
      trailing: [{ id: 'ivy', count: 2 }, { id: 'amaranthus', count: 2 }],
      wrap: { id: 'tissue' },
      ribbon: { id: 'satin', style: 'bow' },
    },
  },
  {
    id: 'lily',
    name: 'Summer lily',
    bouquet: {
      seed: 2718,
      shape: 'round',
      stems: [
        { flower: 'lily', color: 'white', count: 3 },
        { flower: 'lavender', color: 'purple', count: 9 },
        { flower: 'daisy', color: 'white', count: 5 },
      ],
      filler: [{ id: 'babys-breath', count: 3 }],
      greenery: [{ id: 'fern', count: 4 }],
      trailing: [{ id: 'jasmine', count: 3 }],
      wrap: { id: 'kraft' },
      ribbon: { id: 'twine', style: 'bow' },
    },
  },
  {
    id: 'cascade',
    name: 'Bridal cascade',
    bouquet: {
      seed: 1618,
      shape: 'cascade',
      stems: [
        { flower: 'rose', color: 'white', count: 5 },
        { flower: 'peony', color: 'white', count: 2 },
        { flower: 'ranunculus', color: 'white', count: 4 },
      ],
      filler: [{ id: 'babys-breath', count: 6 }],
      greenery: [{ id: 'eucalyptus', count: 4 }],
      trailing: [{ id: 'ivy', count: 3 }, { id: 'jasmine', count: 3 }],
      wrap: { id: 'none' },
      ribbon: { id: 'satin', style: 'tails' },
      accents: ['pearls', 'brooch'],
    },
  },
  {
    id: 'biedermeier',
    name: 'Biedermeier',
    bouquet: {
      seed: 1884,
      shape: 'biedermeier',
      // Rings from the middle out, in entry order.
      stems: [
        { flower: 'rose', color: 'red', count: 1 },
        { flower: 'ranunculus', color: 'pink', count: 6 },
        { flower: 'rose', color: 'white', count: 10 },
      ],
      filler: [{ id: 'babys-breath', count: 10 }],
      greenery: [{ id: 'eucalyptus', count: 7 }],
      wrap: { id: 'tissue' },
      ribbon: { id: 'satin', style: 'bow' },
      accents: ['pearls', 'charm'],
    },
  },
  {
    id: 'cherry',
    name: 'Cherry branches',
    bouquet: {
      seed: 3301,
      shape: 'round',
      stems: [{ flower: 'cherry-blossom', color: 'pink', count: 5 }, { flower: 'cherry-blossom', color: 'deep pink', count: 2 }],
      wrap: { id: 'none' },
      ribbon: { id: 'satin', color: '#f6e7ea', style: 'tails' },
    },
  },
  {
    id: 'mixed',
    name: 'Mixed (30 stems)',
    bouquet: {
      seed: 90210,
      shape: 'round',
      stems: [
        { flower: 'sunflower', color: 'golden', count: 2 },
        { flower: 'rose', color: 'pink', count: 3 },
        { flower: 'rose', color: 'white', count: 3 },
        { flower: 'tulip', color: 'red', count: 8 },
        { flower: 'tulip', color: 'yellow', count: 6 },
        { flower: 'daisy', color: 'white', count: 8 },
      ],
      filler: [{ id: 'babys-breath', count: 10 }],
      greenery: [{ id: 'eucalyptus', count: 7 }, { id: 'fern', count: 7 }],
      wrap: { id: 'kraft' },
      ribbon: { id: 'satin', style: 'tails' },
    },
  },
];

// Sample bouquets for the lab and the bouquet snapshot tests. Each must pass
// validateBouquet. B1.5 swaps in sunflowers and daisies once they exist.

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
    id: 'mixed',
    name: 'Mixed (30 stems)',
    bouquet: {
      seed: 90210,
      shape: 'round',
      stems: [
        { flower: 'rose', color: 'pink', count: 3 },
        { flower: 'rose', color: 'white', count: 3 },
        { flower: 'tulip', color: 'red', count: 12 },
        { flower: 'tulip', color: 'yellow', count: 12 },
      ],
      filler: [{ id: 'babys-breath', count: 10 }],
      greenery: [{ id: 'eucalyptus', count: 7 }, { id: 'fern', count: 7 }],
      wrap: { id: 'kraft' },
      ribbon: { id: 'satin', style: 'tails' },
    },
  },
];

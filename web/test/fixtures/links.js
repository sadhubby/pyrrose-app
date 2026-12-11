// Shared by the unit tests and the browser tests (e2e/).
// Made once by encodeBouquet when the link format shipped. Never regenerate
// this: if the test fails, links people already sent no longer open.
export const GOLDEN = '1.XZBNTgMxDEavUn1sA6JDWyA7hISEoAvEzwZ14Uk9bSCdjOJMS1TNDbgD5-BWHAGlKuqIpe3nJ_vbYs1BrK-hCwVHybfx5a8zVBDmOXRxWkyGxelIQZbUMDQMiaE5Q0EirwT6dYvK-Q0HaAQveWK887uS57uqrSP0Wad6ZGydbXpoYuf85kAX3Uyhss5l-nULO4dGSWWS4zIwxWVfPFNYBOaaQzrA3BpyqYmt_LPGQNbZenFA7Tr9YzaBGuj9-D1QFXu3HpkLKs4JnUKwZZkD25NC0dZ9ks8uxpdmF1ZyOb5I1kneJGO4jjk_NEzBCWYKtY-cZdFD48rxBxSq4FfQeKQVFFYsQoss-vn6_B7c-DBIvlUDchtKcpLF4vNrW0jjo63SUyDzfpuPG7X3z5Pl9Pptens-ng6vinj3_HCNrvsF';
export const GOLDEN_BOUQUET = {
  version: 2, layoutVersion: 1, seed: 20261204, shape: 'cascade',
  stems: [{ flower: 'rose', color: 'red', count: 3 }, { flower: 'tulip', color: 'yellow', count: 2 }],
  filler: [{ id: 'babys-breath', count: 3 }],
  greenery: [{ id: 'eucalyptus', count: 2 }],
  trailing: [{ id: 'ivy', count: 2 }],
  wrap: { id: 'kraft', color: '#c8a27a' },
  ribbon: { id: 'satin', color: '#e3859c', style: 'tails' },
  accents: ['pearls'],
  note: { to: 'Alex', from: 'Sam', message: '🌹 For you, always.' },
  song: { spotifyTrackId: '4uLU6hMCjMI75M1A2tKUQC' },
};

'use strict';

// Authoring tool. Run with Sharp available to regenerate the transparent HUD atlas.
const sharp = require('sharp');
const path = require('node:path');

const icons = [
  ['...##...', '.#.##.#.', '..####..', '###..###', '###..###', '..####..', '.#.##.#.', '...##...'], // Settings
  ['........', '....#...', '...##.#.', '.####..#', '.####..#', '...##.#.', '....#...', '........'], // Audio
  ['.......#', '....#.#.', '...###..', '.####...', '.####...', '...###..', '....#.#.', '.......#'], // Mute
  ['....#...', '...##...', '..#.#...', '.#####..', '##.####.', '.#.####.', '..#.#...', '...##...'], // Return to title
  ['..#.....', '.##.....', '#######.', '.##...#.', '..#...#.', '......#.', '....###.', '........'], // Return to hub
  ['.######.', '.#...##.', '.#...##.', '.######.', '.#....#.', '.#.##.#.', '.#.##.#.', '.######.'], // Save
  ['........', '.###....', '##.####.', '#.....#.', '#..#...#', '#.###..#', '##.#...#', '.######.'], // Load
  ['..####..', '.#....#.', '#...#..#', '#...#..#', '#....#.#', '#......#', '.#....#.', '..####..'], // Log
  ['..####..', '.######.', '..####..', '...##...', '.######.', '..#..#..', '..#..#..', '.##..##.'], // Shift report
];

const tile = 16;
const width = icons.length * tile;
const rgba = Buffer.alloc(width * tile * 4);

icons.forEach((rows, tileIndex) => {
  rows.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === '.') return;
    const offset = ((y + 4) * width + tileIndex * tile + x + 4) * 4;
    rgba.set([255, 225, 184, 255], offset);
  }));
});

sharp(rgba, { raw: { width, height: tile, channels: 4 } }).png()
  .toFile(path.join(__dirname, '..', 'assets', 'ui', 'hud-icons.png')).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });

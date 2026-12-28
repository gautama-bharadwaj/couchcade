// TV renderer registry. Each renderer exports default { draw(ctx, frame) } where
//   frame = { prev, cur, alpha, arena, now }
//   prev/cur = the game's snapshot() from the server, alpha = 0..1 between them.
// Optionally also export onSnapshot(prev, cur, audio) to play sounds and narration when the
// state changes (prev is null on the first snapshot); see public/tv/audio.js.
// Register new games here with the same id as server/games/<id>.js.

import bumper from './bumper.js';
import gala from './gala.js';
import shed from './shed.js';
import stickup from './stickup.js';
import sumo from './sumo.js';
import fuse from './fuse.js';
import potato from './potato.js';
import pillowfort from './pillowfort.js';
import tint from './tint.js';
import hoard from './hoard.js';
import tunein from './tunein.js';
import tidewake from './tidewake.js';
import deepdive from './deepdive.js';
import bazaar from './bazaar.js';
import henhouse from './henhouse.js';
import wreckers from './wreckers.js';
import openmic from './openmic.js';
import doodle from './doodle.js';
import tales from './tales.js';
import crasher from './crasher.js';
import rajdhani from './rajdhani.js';
import sandbox from './sandbox.js';

export const renderers = { bumper, stickup, sumo, gala, shed, fuse, potato, pillowfort, tint, hoard, tunein, tidewake, deepdive, bazaar, henhouse, wreckers, openmic, doodle, tales, crasher, rajdhani, sandbox };

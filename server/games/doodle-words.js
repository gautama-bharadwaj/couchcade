// Doodle Post words: things to draw. Each player picks one of three at the start.
// Mostly easy-to-draw nouns, with some actions and silly pairings that are fun to see garbled.
// Short, so they fit on a phone and read well on the TV.

export const EASY = [
  'apple', 'banana', 'pineapple', 'carrot', 'mushroom', 'pizza', 'hamburger', 'hot dog', 'ice cream', 'cupcake',
  'birthday cake', 'donut', 'popcorn', 'cheese', 'egg', 'sandwich', 'taco', 'cookie', 'lollipop', 'watermelon',
  'cat', 'dog', 'fish', 'shark', 'whale', 'octopus', 'snail', 'spider', 'butterfly', 'bee',
  'owl', 'penguin', 'duck', 'chicken', 'cow', 'pig', 'horse', 'giraffe', 'elephant', 'snake',
  'turtle', 'frog', 'rabbit', 'mouse', 'lion', 'monkey', 'bear', 'crab', 'dinosaur', 'unicorn',
  'house', 'castle', 'tent', 'igloo', 'lighthouse', 'bridge', 'windmill', 'skyscraper', 'barn', 'tree house',
  'tree', 'flower', 'cactus', 'palm tree', 'mountain', 'volcano', 'island', 'rainbow', 'cloud', 'lightning',
  'sun', 'moon', 'star', 'planet', 'comet', 'snowflake', 'tornado', 'waterfall', 'wave', 'desert',
  'car', 'bus', 'train', 'bicycle', 'boat', 'sailboat', 'submarine', 'airplane', 'helicopter', 'rocket',
  'hot air balloon', 'tractor', 'skateboard', 'scooter', 'fire truck', 'ambulance', 'pirate ship', 'canoe', 'roller coaster', 'ferris wheel',
  'umbrella', 'glasses', 'hat', 'crown', 'shoe', 'sock', 'scarf', 'backpack', 'key', 'lock',
  'clock', 'phone', 'camera', 'television', 'lamp', 'candle', 'chair', 'bed', 'bathtub', 'toilet',
  'toothbrush', 'scissors', 'hammer', 'ladder', 'bucket', 'broom', 'kite', 'balloon', 'gift', 'treasure chest',
  'guitar', 'drum', 'piano', 'trumpet', 'microphone', 'headphones', 'robot', 'ghost', 'alien', 'mermaid',
  'snowman', 'dragon', 'wizard', 'pirate', 'knight', 'ninja', 'astronaut', 'clown', 'vampire', 'zombie',
  'heart', 'smiley face', 'anchor', 'sword', 'shield', 'magnet', 'light bulb', 'bomb', 'trophy', 'medal',
  'spaceship', 'flying saucer', 'campfire', 'tooth', 'eye', 'nose', 'hand', 'skeleton', 'brain', 'mustache',
];

export const MEDIUM = [
  'sunburn', 'sneeze', 'hiccups', 'yawn', 'snoring', 'tickle', 'high five', 'hug', 'wink', 'brain freeze',
  'juggling', 'fishing', 'surfing', 'skiing', 'bowling', 'karate', 'yoga', 'ballet', 'boxing', 'camping',
  'gardening', 'knitting', 'painting', 'sleepwalking', 'tightrope', 'trampoline', 'limbo', 'treasure hunt', 'magic trick', 'pillow fight',
  'traffic jam', 'thunderstorm', 'earthquake', 'solar eclipse', 'shooting star', 'black hole', 'quicksand', 'avalanche', 'heatwave', 'puddle',
  'haircut', 'bad hair day', 'birthday party', 'wedding', 'first day of school', 'job interview', 'blind date', 'family photo', 'road trip', 'picnic',
  'alarm clock', 'vending machine', 'washing machine', 'shopping cart', 'mailbox', 'parking meter', 'traffic light', 'escalator', 'elevator', 'revolving door',
  'superhero', 'werewolf', 'mummy', 'genie', 'fairy', 'troll', 'cyclops', 'sea monster', 'yeti', 'sphinx',
  'lifeguard', 'chef', 'firefighter', 'dentist', 'detective', 'referee', 'mail carrier', 'lumberjack', 'beekeeper', 'zookeeper',
  'spaghetti', 'sushi', 'pancakes', 'fried egg', 'corn on the cob', 'cotton candy', 'gingerbread man', 'fortune cookie', 'milkshake', 'bubble gum',
  'jellyfish', 'peacock', 'flamingo', 'kangaroo', 'hedgehog', 'sloth', 'porcupine', 'bat', 'squid', 'seahorse',
];

export const SILLY = [
  'haunted toaster', 'dancing cactus', 'angry cloud', 'shy volcano', 'sleepy dragon', 'robot dog', 'cat burglar', 'flying pig', 'snail race', 'grumpy sun',
  'pizza delivery', 'cow on a trampoline', 'shark in a bathtub', 'penguin in a sauna', 'moon with a mustache', 'banana phone', 'octopus chef', 'giraffe in a scarf', 'tiny elephant', 'giant ant',
  'ghost on vacation', 'wizard at the dentist', 'pirate karaoke', 'dinosaur birthday', 'alien selfie', 'vampire at the beach', 'snowman in the desert', 'robot in love', 'knight on a scooter', 'mermaid on a bicycle',
  'cheese moon', 'hot dog costume', 'chicken crossing the road', 'bear hug', 'couch potato', 'dog in a raincoat', 'sock monster', 'teddy bear picnic', 'lost balloon', 'broken umbrella',
  'goldfish in a bowl', 'frog prince', 'treasure map', 'message in a bottle', 'castle in the clouds', 'king of the jungle', 'monster under the bed', 'early bird', 'worm on a hook', 'bee sting',
];

export const ALL = [...EASY, ...MEDIUM, ...SILLY];

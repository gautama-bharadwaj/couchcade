// The map for Peak Hour (server/games/metro.js): Bengaluru, drawn loosely to the real layout of the
// city and stretched where the middle gets crowded, so names stay readable on the TV.
//
// Map units are TV pixels inside the board (about 1120 x 850, north up). `label` says which side
// of the station its name sits ('r', 'l', 't', 'b'), chosen so names don't hit the tracks.
// Lengths are in metro cars; colors are the six lines (see LINES in metro.js) or 'grey' (any one line).

export const STATIONS = [
  { id: 'airport', name: 'Airport', x: 820, y: 50, label: 'r' },
  { id: 'yelahanka', name: 'Yelahanka', x: 560, y: 120, label: 'l' },
  { id: 'hebbal', name: 'Hebbal', x: 540, y: 240, label: 'l' },
  { id: 'manyata', name: 'Manyata', x: 700, y: 215, label: 'r' },
  { id: 'nelamangala', name: 'Nelamangala', x: 80, y: 170, label: 't' },
  { id: 'peenya', name: 'Peenya', x: 260, y: 215, label: 't' },
  { id: 'yeshwanthpur', name: 'Yeshwanthpur', x: 390, y: 280, label: 'l' },
  { id: 'hoskote', name: 'Hoskote', x: 1050, y: 215, label: 't' },
  { id: 'malleshwaram', name: 'Malleshwaram', x: 450, y: 345, label: 'r' },
  { id: 'rajajinagar', name: 'Rajajinagar', x: 310, y: 370, label: 'l' },
  { id: 'majestic', name: 'Majestic', x: 465, y: 445, label: 'l' },
  { id: 'cubbon', name: 'Cubbon Park', x: 590, y: 410, label: 't' },
  { id: 'mgroad', name: 'MG Road', x: 700, y: 430, label: 'b' },
  { id: 'indiranagar', name: 'Indiranagar', x: 815, y: 420, label: 't' },
  { id: 'banaswadi', name: 'Banaswadi', x: 785, y: 310, label: 'l' },
  { id: 'krpuram', name: 'KR Puram', x: 920, y: 320, label: 't' },
  { id: 'whitefield', name: 'Whitefield', x: 1060, y: 400, label: 'b' },
  { id: 'marathahalli', name: 'Marathahalli', x: 940, y: 480, label: 'r' },
  { id: 'vijayanagar', name: 'Vijayanagar', x: 310, y: 490, label: 'l' },
  { id: 'kengeri', name: 'Kengeri', x: 90, y: 580, label: 'b' },
  { id: 'lalbagh', name: 'Lalbagh', x: 565, y: 525, label: 'r' },
  { id: 'basavanagudi', name: 'Basavanagudi', x: 450, y: 560, label: 'l' },
  { id: 'banashankari', name: 'Banashankari', x: 330, y: 640, label: 'l' },
  { id: 'jayanagar', name: 'Jayanagar', x: 530, y: 635, label: 'r' },
  { id: 'jpnagar', name: 'JP Nagar', x: 440, y: 730, label: 'l' },
  { id: 'koramangala', name: 'Koramangala', x: 690, y: 565, label: 'r' },
  { id: 'silkboard', name: 'Silk Board', x: 650, y: 670, label: 'l' },
  { id: 'hsr', name: 'HSR Layout', x: 790, y: 650, label: 'r' },
  { id: 'bellandur', name: 'Bellandur', x: 880, y: 570, label: 'r' },
  { id: 'sarjapur', name: 'Sarjapur', x: 1030, y: 670, label: 'b' },
  { id: 'ecity', name: 'Electronic City', short: 'E-City', x: 790, y: 780, label: 'r' },
  { id: 'bannerghatta', name: 'Bannerghatta', x: 560, y: 800, label: 'l' },
];

// [from, to, cars, line]. A pair listed twice is a double route (two tracks side by side).
export const ROUTES = [
  ['airport', 'yelahanka', 5, 'lake'], ['airport', 'manyata', 4, 'violet'], ['airport', 'hoskote', 5, 'grey'],
  ['yelahanka', 'hebbal', 2, 'gulmohar'], ['yelahanka', 'hebbal', 2, 'champa'], ['yelahanka', 'peenya', 5, 'lotus'],
  ['yelahanka', 'nelamangala', 6, 'grey'], ['hebbal', 'manyata', 3, 'neem'], ['hebbal', 'yeshwanthpur', 3, 'violet'],
  ['hebbal', 'malleshwaram', 2, 'lake'], ['manyata', 'banaswadi', 2, 'gulmohar'], ['manyata', 'krpuram', 4, 'champa'],
  ['nelamangala', 'peenya', 3, 'neem'], ['nelamangala', 'kengeri', 6, 'gulmohar'], ['peenya', 'yeshwanthpur', 3, 'grey'],
  ['peenya', 'rajajinagar', 3, 'grey'], ['yeshwanthpur', 'malleshwaram', 2, 'grey'], ['yeshwanthpur', 'rajajinagar', 2, 'neem'],
  ['hoskote', 'krpuram', 3, 'lotus'], ['hoskote', 'whitefield', 3, 'champa'], ['malleshwaram', 'majestic', 2, 'violet'],
  ['malleshwaram', 'cubbon', 3, 'neem'], ['rajajinagar', 'majestic', 3, 'gulmohar'], ['rajajinagar', 'vijayanagar', 2, 'lake'],
  ['majestic', 'cubbon', 2, 'grey'], ['majestic', 'cubbon', 2, 'champa'], ['majestic', 'vijayanagar', 3, 'lotus'],
  ['majestic', 'basavanagudi', 2, 'grey'], ['majestic', 'lalbagh', 2, 'grey'], ['cubbon', 'mgroad', 2, 'violet'],
  ['cubbon', 'mgroad', 2, 'grey'], ['cubbon', 'lalbagh', 2, 'grey'], ['mgroad', 'indiranagar', 2, 'lake'],
  ['mgroad', 'indiranagar', 2, 'champa'], ['mgroad', 'banaswadi', 3, 'neem'], ['mgroad', 'koramangala', 2, 'grey'],
  ['indiranagar', 'banaswadi', 2, 'violet'], ['indiranagar', 'krpuram', 3, 'neem'], ['indiranagar', 'marathahalli', 2, 'lotus'],
  ['indiranagar', 'koramangala', 3, 'grey'], ['banaswadi', 'krpuram', 2, 'lake'], ['krpuram', 'whitefield', 3, 'violet'],
  ['krpuram', 'whitefield', 3, 'gulmohar'], ['krpuram', 'marathahalli', 3, 'grey'], ['whitefield', 'marathahalli', 2, 'grey'],
  ['whitefield', 'sarjapur', 5, 'lotus'], ['marathahalli', 'bellandur', 2, 'lake'], ['vijayanagar', 'kengeri', 4, 'champa'],
  ['vijayanagar', 'banashankari', 3, 'grey'], ['kengeri', 'banashankari', 4, 'violet'], ['kengeri', 'bannerghatta', 6, 'grey'],
  ['basavanagudi', 'lalbagh', 2, 'neem'], ['basavanagudi', 'banashankari', 2, 'gulmohar'], ['basavanagudi', 'jayanagar', 2, 'lake'],
  ['lalbagh', 'jayanagar', 2, 'champa'], ['lalbagh', 'koramangala', 2, 'gulmohar'], ['banashankari', 'jpnagar', 2, 'lake'],
  ['jayanagar', 'jpnagar', 2, 'grey'], ['jayanagar', 'silkboard', 2, 'neem'], ['jpnagar', 'bannerghatta', 2, 'grey'],
  ['jpnagar', 'silkboard', 4, 'lotus'], ['koramangala', 'silkboard', 2, 'champa'], ['koramangala', 'silkboard', 2, 'lake'],
  ['koramangala', 'bellandur', 3, 'lotus'], ['koramangala', 'hsr', 2, 'neem'], ['silkboard', 'hsr', 2, 'grey'],
  ['silkboard', 'ecity', 3, 'grey'], ['silkboard', 'ecity', 3, 'gulmohar'], ['hsr', 'bellandur', 2, 'violet'],
  ['hsr', 'sarjapur', 4, 'champa'], ['hsr', 'ecity', 2, 'lake'], ['bellandur', 'sarjapur', 3, 'grey'],
  ['sarjapur', 'ecity', 5, 'neem'], ['bannerghatta', 'ecity', 4, 'violet'],
];

// Trips: [from, to, points]. Points are the fewest cars that join the two (a fair price for the trip).
// Each player starts with one long trip and three short ones.
export const LONG_TRIPS = [
  ['airport', 'ecity', 15], ['nelamangala', 'whitefield', 18], ['kengeri', 'hoskote', 19], ['yelahanka', 'bannerghatta', 14],
  ['peenya', 'sarjapur', 16], ['airport', 'kengeri', 17], ['nelamangala', 'ecity', 16], ['hoskote', 'jpnagar', 15],
];
export const SHORT_TRIPS = [
  ['majestic', 'whitefield', 10], ['hebbal', 'koramangala', 8], ['yeshwanthpur', 'silkboard', 10], ['malleshwaram', 'hsr', 8],
  ['rajajinagar', 'indiranagar', 9], ['vijayanagar', 'mgroad', 7], ['cubbon', 'bellandur', 7], ['lalbagh', 'krpuram', 8],
  ['basavanagudi', 'marathahalli', 9], ['jayanagar', 'manyata', 11], ['banashankari', 'cubbon', 6], ['jpnagar', 'majestic', 6],
  ['airport', 'mgroad', 9], ['yelahanka', 'majestic', 6], ['peenya', 'lalbagh', 8], ['kengeri', 'majestic', 7],
  ['hoskote', 'indiranagar', 6], ['banaswadi', 'sarjapur', 9], ['manyata', 'whitefield', 7], ['hsr', 'whitefield', 6],
  ['ecity', 'koramangala', 4], ['bannerghatta', 'lalbagh', 6], ['nelamangala', 'yeshwanthpur', 6], ['jayanagar', 'ecity', 5],
  ['banashankari', 'hsr', 8], ['vijayanagar', 'jayanagar', 7], ['marathahalli', 'ecity', 6], ['hebbal', 'banaswadi', 5],
];

// The map for Rajdhani (server/games/rajdhani.js): India, drawn loosely to the real layout and
// stretched where the north gets crowded (Delhi, Agra, Jaipur, Chandigarh), so names stay readable
// on the TV. Coastal cities sit where they really are, so the coastline in public/art/rajdhani.js
// (which uses the same projection) runs past them.
//
// Map units are TV pixels inside the board (about 1120 x 850, north up). `label` says which side
// of the city its name sits ('r', 'l', 't', 'b'), chosen so names don't hit the tracks.
// Lengths are in coaches; colors are the six lines (see LINES in rajdhani.js) or 'grey' (any one line).

export const STATIONS = [
  { id: 'srinagar', name: 'Srinagar', x: 283, y: 34, label: 'r' },
  { id: 'amritsar', name: 'Amritsar', x: 275, y: 100, label: 'l' },
  { id: 'chandigarh', name: 'Chandigarh', x: 350, y: 128, label: 'r' },
  { id: 'delhi', name: 'Delhi', x: 375, y: 195, label: 'l' },
  { id: 'lucknow', name: 'Lucknow', x: 505, y: 245, label: 't' },
  { id: 'darjeeling', name: 'Darjeeling', x: 756, y: 249, label: 't' },
  { id: 'agra', name: 'Agra', x: 430, y: 250, label: 'b' },
  { id: 'jaisalmer', name: 'Jaisalmer', x: 146, y: 253, label: 't' },
  { id: 'jaipur', name: 'Jaipur', x: 305, y: 262, label: 'l' },
  { id: 'guwahati', name: 'Guwahati', x: 879, y: 276, label: 't' },
  { id: 'patna', name: 'Patna', x: 647, y: 293, label: 't' },
  { id: 'varanasi', name: 'Varanasi', x: 580, y: 305, label: 'r' },
  { id: 'imphal', name: 'Imphal', x: 956, y: 317, label: 'b' },
  { id: 'udaipur', name: 'Udaipur', x: 240, y: 318, label: 'l' },
  { id: 'bhopal', name: 'Bhopal', x: 385, y: 360, label: 'r' },
  { id: 'bhuj', name: 'Bhuj', x: 103, y: 364, label: 'l' },
  { id: 'ahmedabad', name: 'Ahmedabad', x: 205, y: 371, label: 'b' },
  { id: 'kolkata', name: 'Kolkata', x: 760, y: 385, label: 'r' },
  { id: 'indore', name: 'Indore', x: 305, y: 395, label: 'r' },
  { id: 'raipur', name: 'Raipur', x: 523, y: 425, label: 'r' },
  { id: 'nagpur', name: 'Nagpur', x: 434, y: 429, label: 'l' },
  { id: 'bhubaneswar', name: 'Bhubaneswar', x: 671, y: 454, label: 'r' },
  { id: 'mumbai', name: 'Mumbai', x: 216, y: 492, label: 'l' },
  { id: 'pune', name: 'Pune', x: 290, y: 525, label: 'l' },
  { id: 'vizag', name: 'Visakhapatnam', x: 579, y: 534, label: 'r' },
  { id: 'hyderabad', name: 'Hyderabad', x: 413, y: 543, label: 'r' },
  { id: 'vijayawada', name: 'Vijayawada', x: 489, y: 570, label: 'r' },
  { id: 'goa', name: 'Goa', x: 249, y: 601, label: 'l' },
  { id: 'bengaluru', name: 'Bengaluru', x: 390, y: 672, label: 'b' },
  { id: 'chennai', name: 'Chennai', x: 475, y: 675, label: 'r' },
  { id: 'mangaluru', name: 'Mangaluru', x: 285, y: 680, label: 'l' },
  { id: 'madurai', name: 'Madurai', x: 415, y: 765, label: 'r' },
  { id: 'kochi', name: 'Kochi', x: 335, y: 771, label: 'l' },
  { id: 'kanyakumari', name: 'Kanyakumari', x: 379, y: 827, label: 'r' },
];

// [from, to, coaches, line]. A pair listed twice is a double route (two tracks side by side).
export const ROUTES = [
  ['srinagar', 'amritsar', 2, 'grey'], ['srinagar', 'chandigarh', 3, 'indigo'], ['amritsar', 'chandigarh', 2, 'turmeric'],
  ['amritsar', 'jaisalmer', 5, 'cardamom'], ['amritsar', 'delhi', 3, 'jamun'], ['chandigarh', 'delhi', 2, 'rose'],
  ['chandigarh', 'delhi', 2, 'chilli'], ['chandigarh', 'lucknow', 5, 'grey'], ['delhi', 'jaipur', 2, 'grey'],
  ['delhi', 'jaipur', 2, 'turmeric'], ['delhi', 'agra', 2, 'grey'], ['delhi', 'agra', 2, 'cardamom'],
  ['delhi', 'lucknow', 3, 'indigo'], ['jaipur', 'agra', 3, 'grey'], ['jaipur', 'jaisalmer', 4, 'chilli'],
  ['jaipur', 'udaipur', 2, 'rose'], ['jaipur', 'indore', 3, 'jamun'], ['jaisalmer', 'bhuj', 3, 'turmeric'],
  ['jaisalmer', 'udaipur', 3, 'grey'], ['udaipur', 'ahmedabad', 2, 'jamun'], ['udaipur', 'indore', 3, 'chilli'],
  ['bhuj', 'ahmedabad', 3, 'rose'], ['agra', 'lucknow', 2, 'turmeric'], ['agra', 'bhopal', 3, 'grey'],
  ['lucknow', 'varanasi', 2, 'rose'], ['lucknow', 'varanasi', 2, 'jamun'], ['lucknow', 'darjeeling', 6, 'chilli'],
  ['varanasi', 'patna', 2, 'indigo'], ['varanasi', 'raipur', 3, 'grey'], ['varanasi', 'bhopal', 5, 'cardamom'],
  ['patna', 'kolkata', 4, 'jamun'], ['patna', 'kolkata', 4, 'turmeric'], ['patna', 'darjeeling', 3, 'grey'],
  ['darjeeling', 'guwahati', 3, 'rose'], ['darjeeling', 'kolkata', 3, 'indigo'], ['kolkata', 'guwahati', 4, 'grey'],
  ['guwahati', 'imphal', 2, 'indigo'], ['kolkata', 'imphal', 5, 'grey'], ['kolkata', 'bhubaneswar', 3, 'cardamom'],
  ['kolkata', 'bhubaneswar', 3, 'rose'], ['bhubaneswar', 'raipur', 4, 'grey'], ['bhubaneswar', 'vizag', 3, 'indigo'],
  ['raipur', 'nagpur', 2, 'cardamom'], ['raipur', 'vizag', 3, 'chilli'], ['bhopal', 'nagpur', 2, 'grey'],
  ['bhopal', 'indore', 2, 'turmeric'], ['indore', 'ahmedabad', 3, 'grey'], ['indore', 'mumbai', 3, 'rose'],
  ['ahmedabad', 'mumbai', 3, 'turmeric'], ['ahmedabad', 'mumbai', 3, 'indigo'], ['mumbai', 'pune', 2, 'jamun'],
  ['mumbai', 'pune', 2, 'cardamom'], ['mumbai', 'goa', 3, 'grey'], ['pune', 'nagpur', 4, 'grey'],
  ['pune', 'hyderabad', 3, 'rose'], ['pune', 'goa', 2, 'chilli'], ['nagpur', 'hyderabad', 3, 'jamun'],
  ['hyderabad', 'vijayawada', 2, 'turmeric'], ['vijayawada', 'vizag', 2, 'jamun'], ['vijayawada', 'chennai', 3, 'cardamom'],
  ['hyderabad', 'bengaluru', 3, 'indigo'], ['hyderabad', 'chennai', 4, 'chilli'], ['goa', 'mangaluru', 2, 'grey'],
  ['goa', 'bengaluru', 4, 'grey'], ['mangaluru', 'bengaluru', 3, 'turmeric'], ['mangaluru', 'kochi', 3, 'rose'],
  ['bengaluru', 'chennai', 2, 'jamun'], ['bengaluru', 'chennai', 2, 'grey'], ['bengaluru', 'madurai', 2, 'grey'],
  ['chennai', 'madurai', 3, 'turmeric'], ['kochi', 'madurai', 2, 'jamun'], ['kochi', 'kanyakumari', 2, 'cardamom'],
  ['madurai', 'kanyakumari', 2, 'indigo'], ['bengaluru', 'kochi', 3, 'chilli'],
];

// Trips: [from, to, points]. Points are the fewest coaches that join the two cities.
// Each player starts with one long trip and three short ones.
export const LONG_TRIPS = [
  ['srinagar', 'kanyakumari', 22], ['bhuj', 'imphal', 23], ['mumbai', 'guwahati', 18], ['amritsar', 'chennai', 17],
  ['jaisalmer', 'kolkata', 17], ['delhi', 'kochi', 16], ['darjeeling', 'goa', 16], ['srinagar', 'bhubaneswar', 17],
];
export const SHORT_TRIPS = [
  ['delhi', 'mumbai', 8], ['delhi', 'kolkata', 11], ['mumbai', 'chennai', 9], ['kolkata', 'chennai', 11],
  ['delhi', 'varanasi', 5], ['jaipur', 'mumbai', 6], ['agra', 'patna', 6], ['lucknow', 'nagpur', 7],
  ['bhopal', 'hyderabad', 5], ['ahmedabad', 'pune', 5], ['amritsar', 'agra', 5], ['chandigarh', 'jaipur', 4],
  ['udaipur', 'bhopal', 5], ['bhuj', 'indore', 6], ['nagpur', 'vizag', 5], ['raipur', 'kolkata', 7],
  ['patna', 'guwahati', 6], ['darjeeling', 'imphal', 5], ['hyderabad', 'goa', 5], ['pune', 'bengaluru', 6],
  ['bengaluru', 'kanyakumari', 4], ['chennai', 'kochi', 5], ['mangaluru', 'madurai', 5], ['vijayawada', 'bengaluru', 5],
  ['bhubaneswar', 'hyderabad', 7], ['goa', 'kochi', 5], ['jaisalmer', 'ahmedabad', 5], ['varanasi', 'darjeeling', 5],
];

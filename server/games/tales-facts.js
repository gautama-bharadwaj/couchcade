// Tall Tales' question bank: strange-but-true facts with one piece missing (___).
//
// Every line is   fact with ___ | answer;other accepted answers | house fake;house fake;…
//   - the first answer is the one shown; the others are also counted as "the truth" when a
//     player types them as a fake (so they get asked for another one);
//   - house fakes fill the board when there are few players, and bots write them.
// Lines starting with # are section headings.
//
// All original wording, written for Couchcade from widely documented facts (facts themselves can't
// be owned; nothing here is copied from another game or quiz). Pick facts that are true, surprising
// and checkable, with a short answer that's hard to guess, so fakes have a chance. Avoid myths
// ("goldfish forget in 3 seconds") and anything that changes over time (records, counts of moons).
// test/tales.test.mjs checks the format, and that no house fake is close enough to count as the truth.

const RAW = `
# Animals
A group of flamingos is called a ___. | flamboyance | parade;blush;fiesta;pinkery
A group of crows is called a ___. | murder | council;gossip;shadow;riot
A group of owls is called a ___. | parliament | library;senate;hoot;wisdom
A group of porcupines is called a ___. | prickle | pincushion;needle;bristle;thorn
A group of jellyfish is called a ___. | smack;bloom | wobble;jiggle;sting;splat
A group of rhinos is called a ___. | crash | stomp;wall;thunder;charge
A group of ferrets is called a ___. | business | mischief;scurry;wiggle;gang
A group of giraffes standing together is called a ___. | tower | steeple;ladder;skyline;forest
A group of hippos is called a ___. | bloat | wallow;puddle;belly;splash
A group of zebras is called a ___. | dazzle | stripe;barcode;zigzag;piano
A group of cats is called a ___. | clowder | purr;nap;mischief;fluff
A group of larks is called an ___. | exaltation | anthem;encore;uproar;aria
A group of ravens is called an ___. | unkindness | omen;eclipse;outrage;ink
A group of goldfinches is called a ___. | charm | glitter;sparkle;flutter;locket
A group of hedgehogs is called an ___. | array | arsenal;armory;assembly;alarm
A group of cobras is called a ___. | quiver | hiss;coil;venom;dance
A group of sharks is called a ___. | shiver | frenzy;fin;bite;tremble
A group of lemurs is called a ___. | conspiracy | circus;party;tribe;chorus
A group of wombats is called a ___. | wisdom | burrow;waddle;bundle;tumble
A group of butterflies is called a ___. | kaleidoscope;flutter;rabble | rainbow;flicker;swirl;whisper
A group of otters floating in water is called a ___. | raft | float;splash;slide;bob
A baby puffin is called a ___. | puffling | pufflet;puffkin;muffin;nibbler
A baby platypus is called a ___. | puggle | platypup;pebble;nibbler;dabble
A baby hedgehog is called a ___. | hoglet | hedgie;spikelet;pricklet;nubbin
A young eel is called an ___. | elver | eelet;inchling;wrigglet;ellie
A male ferret is called a ___. | hob | jack;buck;tom;dob
Wombats are famous for producing poop shaped like ___. | cubes;cube;squares;square;dice | stars;spirals;triangles;rings
Koalas have ___ so similar to humans' that they could confuse a crime scene investigator. | fingerprints;fingerprint;prints | teeth;ears;voices;eyelashes
Sea otters often hold ___ while they sleep so they don't drift apart. | hands;paws;each others paws;each others hands | tails;whiskers;ears;noses
A shrimp's heart is in its ___. | head | tail;back;legs;belly
An octopus has ___ hearts. | three;3 | two;five;eight;nine
An octopus has ___ blood. | blue | green;purple;clear;golden
Butterflies taste things with their ___. | feet;legs;foot | wings;antennae;eyes;tails
Horses are physically unable to ___. | vomit;throw up;puke;be sick | sneeze;yawn;kneel;swim
Rats make a laughing sound when they are ___. | tickled;tickling | dreaming;full;praised;scared
The national animal of Scotland is the ___. | unicorn | dragon;stag;griffin;loch ness monster
A house cat has ___ muscles in each ear. | 32;thirty two | 12;9;50;4
Sloths can hold their breath for up to ___ minutes by slowing their heart rate. | 40;forty | 5;15;90;12
In seahorses, it's the ___ who carries the eggs and gives birth. | male;father;dad;males | eldest;grandmother;smallest;strongest
A hippo's sweat is ___. | red;pink;reddish;orange | blue;green;black;purple
Gentoo penguins court a partner by giving them a ___. | pebble;stone;rock | fish;feather;shell;dance
In a 1995 study, pigeons learned to tell apart paintings by Picasso and ___. | Monet | Van Gogh;Rembrandt;Da Vinci;Dali
Honeybees ___ to tell each other where to find food. | dance;dancing;waggle;wiggle | hum;sing;wrestle;glow
A clam nicknamed ___ was found to be 507 years old. | Ming | Methuselah;Grandpa;Shelly;Old Tom
The so-called ___ jellyfish can turn back into a baby when it's old or hurt. | immortal | phoenix;zombie;backwards;Benjamin
A species of horse fly was named after ___ because of its golden rear end. | Beyonce;Beyonce Knowles | Jennifer Lopez;Kim Kardashian;Shakira;Nicki Minaj
Crocodiles can't stick out their ___. | tongues;tongue | claws;chins;necks;eyes
Starfish have no brain and no ___. | blood | eyes;mouth;stomach;legs
Some house cats are allergic to ___. | humans;people;us;human | catnip;mice;sunlight;tuna
A woodpecker's tongue is so long it wraps around its ___. | skull;brain;head | beak;neck;heart;eyes
Kangaroos can't walk ___. | backwards;backward | uphill;slowly;quietly;on sand
Cheetahs can't ___. | roar | purr;climb;swim;hiss
An ostrich's eye is bigger than its ___. | brain | heart;beak;stomach;wings
Goats have ___ pupils. | rectangular;square;rectangle;horizontal;slit | heart shaped;triangular;star shaped;double
The skin under a polar bear's white fur is ___. | black;dark | pink;blue;white;grey
Bumblebees and honeybees can learn to recognize human ___. | faces;face | voices;names;handwriting;laughs
Dolphins use signature whistles that work like ___. | names;name | hugs;maps;songs;jokes
Some turtles can breathe through their ___. | butts;butt;bottom;rear;cloaca;behind | ears;shells;feet;eyes
Dalmatian puppies are born ___. | white;all white;without spots;spotless | black;brown;grey;striped
A giraffe's tongue is ___. | blue;purple;black;dark blue;dark;bluish black | green;yellow;orange;spotted
Owls can't move their ___. | eyes;eyeballs;eye | tongues;toes;necks;ears
Squirrels plant thousands of ___ a year by forgetting where they buried their nuts. | trees;tree;oak trees | flowers;gardens;bushes;mushrooms
A rhino's horn is made of the same stuff as ___. | fingernails;hair;nails;keratin;your fingernails | bone;ivory;teeth;antlers
The whale's closest living relative on land is the ___. | hippo;hippopotamus | otter;seal;pig;moose
The elephant's closest living relatives include the hyrax and the ___. | manatee;sea cow;dugong | rhino;hippo;walrus;tapir
Sharks have existed for longer than ___. | trees;tree | jellyfish;sponges;worms;coral
Cats can't taste ___. | sweet;sweetness;sugar;sweet things | salt;sour;bitter;meat
A dog's nose print is as unique as a human ___. | fingerprint;fingerprints | face;voice;signature;smile
Killer whales are actually a kind of ___. | dolphin;dolphins | whale;shark;porpoise;seal
Despite the name, an electric eel is really a kind of ___. | knifefish;knife fish | catfish;eel;ray;shark
The hagfish escapes predators by oozing buckets of ___. | slime;mucus;goo | ink;foam;bubbles;smoke
The pistol shrimp snaps its claw so fast it makes a flash of ___. | light | smoke;steam;ink;color
The glass frog has ___ skin on its belly. | transparent;see through;clear | blue;glowing;golden;mirrored
Wood frogs can survive the winter frozen ___. | solid;solid ice;stiff | upside down;in mud;underwater;in trees
A ___ named Mike lived for 18 months after losing his head in 1945. | chicken;rooster;cockerel | turkey;goose;duck;pheasant
The oldest cat on record, Creme Puff, lived to the age of ___. | 38;thirty eight | 25;29;31;44
The longest recorded flight of a chicken lasted ___ seconds. | 13;thirteen | 3;30;45;90
Koalas aren't bears at all. They're ___. | marsupials;marsupial | rodents;monkeys;sloths;raccoons

# Food and drink
Botanically, bananas count as ___, but strawberries don't. | berries;berry | vegetables;nuts;herbs;seeds
Peanuts aren't nuts. They are ___. | legumes;legume;beans;peas;bean | seeds;berries;roots;grains
Edible honey thousands of years old has been found in ancient Egyptian ___. | tombs;tomb;graves | temples;palaces;shipwrecks;wells
Flamingos are pink because of their ___. | food;diet;shrimp;algae | sunburn;mud;mothers;bones
Before the 1600s, most farmed carrots were ___ or yellow. | purple;violet | blue;green;red;pink
Apples float because they are about 25% ___. | air | sugar;juice;fiber;wax
A pineapple plant takes about ___ years to grow a pineapple. | two;2;one and a half;1.5 | five;ten;seven;four
Cashews grow hanging from the bottom of a fruit called the cashew ___. | apple | pear;plum;pod;berry
Almond trees belong to the ___ family. | rose | walnut;palm;oak;lily
Ripe cranberries can ___, and farmers use that to sort them. | bounce;bouncing | glow;squeak;sink;whistle
Before the fruit arrived, English speakers called the color orange ___. | yellow red;red yellow;geoluhread | sunset;amber;carrot;tawny
Hawaiian pizza was invented in ___. | Canada;Ontario | Hawaii;Australia;Germany;California
Fortune cookies most likely came from ___. | Japan | China;Korea;Hong Kong;Vietnam
The Caesar salad was invented in ___. | Mexico;Tijuana | Italy;Rome;Greece;Spain
German chocolate cake is named after Samuel ___, an American who worked for a chocolate company. | German | Black;Forest;Schmidt;Klein
The croissant's ancestor, the kipferl, came from ___. | Austria;Vienna | France;Belgium;Switzerland;Hungary
The word ketchup probably comes from a Chinese word for a sauce made from fermented ___. | fish;anchovies | tomatoes;soybeans;plums;chilies
Nachos were invented in 1943 for a group of hungry army ___. | wives;army wives;soldiers wives | cooks;nurses;pilots;generals
Pizza Margherita is said to be named after an Italian ___. | queen | daisy;princess;opera singer;ship
The Aztecs used cacao beans as ___. | money;currency;cash | paint;glue;perfume;soap
In the 1700s, many Europeans called the tomato the poison ___. | apple | berry;plum;pepper;cherry
Pretzels are said to have been shaped by monks to look like arms crossed in ___. | prayer;praying | a hug;anger;a dance;sleep
The original Twinkie had a ___ cream filling. | banana | vanilla;strawberry;coconut;marshmallow
Pepsi was first sold under the name ___. | Brad's Drink;Brads Drink | Doc's Fizz;Carolina Cola;Pep Water;Bert's Tonic
In the 1830s, ketchup was sold as ___. | medicine;a medicine;pills;tomato pills | paint;hair gel;perfume;dye
Coca-Cola was first sold as a ___. | medicine;tonic;nerve tonic;patent medicine | mouthwash;dessert topping;paint thinner;hair dye
7 Up originally contained the mood-stabilizing drug ___. | lithium | caffeine;aspirin;menthol;vitamin c
Fanta was invented in 1940 in ___, when Coca-Cola syrup couldn't be shipped there. | Germany | Italy;Brazil;Japan;Spain
The holes in Swiss cheese are called ___. | eyes;eye | bubbles;pockets;windows;moons
Swiss cheese that comes out with no holes is called ___. | blind;blind cheese | plain;deaf;sleepy;bald
Mozzarella was first made from ___ milk. | buffalo;water buffalo | goat;sheep;camel;donkey
Most of the green wasabi served in restaurants is really ___. | horseradish | mustard;avocado;peas;spinach
The fake crab in sushi rolls is usually made from ___. | fish;pollock;white fish;whitefish | tofu;chicken;squid;jellyfish
Gummy bears were invented in ___. | Germany | Belgium;Switzerland;America;Austria
Ice cream cones became a hit at the 1904 World's Fair in ___. | St. Louis;Saint Louis;St Louis | Chicago;New York;Paris;Philadelphia
Chicken tikka masala is often said to have been invented in ___. | Scotland;Glasgow | Delhi;Mumbai;Bangladesh;Kashmir
Spaghetti and meatballs is an ___ invention. | American;Italian American;Italian-American | Roman;Sicilian;Greek;Spanish
In 2018, Sweden's official Twitter account said Swedish meatballs came from ___. | Turkey | Norway;Russia;Germany;Poland
In Denmark, Danish pastries are called ___ bread. | Vienna;Viennese | Swedish;sweet;morning;butter
In France, French toast is called pain perdu, which means ___ bread. | lost | sweet;eggy;golden;sleepy
English muffins were invented in ___. | America;the United States;New York;USA;US;United States | England;Ireland;Wales;Scotland
In Turkish, the turkey bird is called hindi, which means ___. | Indian;from India;India | Turkish;big chicken;gobbler;American
Ripe bananas glow ___ under a black light. | blue | green;pink;orange;red
The tiny seeds on a strawberry are each actually a ___. | fruit;fruits;achene;seed fruit | pollen;flower;thorn;sugar crystal
Broccoli, cabbage, kale and cauliflower are all the same plant ___. | species | farm;root;seed;flower
The Popsicle was invented by accident by an ___-year-old boy. | 11;eleven | 7;9;14;16
Cotton candy was co-invented by a ___. | dentist | baker;clown;chemist;sheep farmer
The microwave oven was invented after a radar engineer noticed his ___ had melted. | chocolate bar;candy bar;chocolate;peanut bar | crayon;lipstick;sandwich;ice cream
Corn Flakes were first made at a health ___ in Michigan. | sanitarium;sanatorium;spa;resort;retreat | monastery;school;prison;army base
In the 1700s, Londoners could get into the royal zoo by bringing a ___ to feed the lions. | cat or dog;cat;dog;dog or cat | rat;rabbit;goat;loaf of bread
Pineapples were so prized in 18th-century Britain that people would ___ them for parties. | rent;rented;hire;hired | frame;bury;wear;steal
Animal crackers boxes have a string so they could be hung on a ___. | Christmas tree;tree | doorknob;stroller;bike;bedpost
The marshmallows in Lucky Charms are officially called ___. | marbits | charmies;mallows;lucklets;sweeties
Kleenex was first sold in 1924 for removing ___. | makeup;cold cream;make up | dust;ink;grease;sweat
In colonial America, lobster was so common it was fed to ___. | prisoners;servants;pigs;slaves;prisoner | royalty;guests;babies;priests

# Inventions and companies
Nintendo started in 1889 by making ___. | playing cards;cards;hanafuda | umbrellas;bicycles;noodles;fireworks
Play-Doh was first sold as ___. | wallpaper cleaner;a wallpaper cleaner;cleaner | window putty;chewing gum;denture glue;soap
Bubble Wrap was first meant to be ___. | wallpaper;textured wallpaper | shoe padding;swimming floats;a mattress;rain coats
The first product ever scanned with a barcode was a pack of ___. | chewing gum;gum | cigarettes;bananas;batteries;cookies
The man who designed the Pringles can asked to be buried in a ___. | Pringles can;pringles tube;can | snow globe;cookie jar;coffee tin;golf bag
The first item sold on eBay was a broken ___. | laser pointer | toaster;printer;calculator;Pez dispenser
The first webcam was pointed at a ___ at Cambridge University. | coffee pot;coffeepot;coffee machine | fish tank;door;parking lot;tea kettle
The first video ever uploaded to YouTube was filmed at a ___. | zoo | beach;party;skate park;kitchen
An early version of the chainsaw was invented in the 1780s to help with ___. | childbirth;giving birth;surgery;births;birth | ice fishing;cutting cheese;shipbuilding;haircuts
Velcro was invented after a man found ___ stuck to his dog. | burrs;burr;burdock;seeds;burs | ticks;gum;moss;spiderwebs
Post-it notes came from a failed attempt to make a super-strong ___. | glue;adhesive | tape;paper;cement;plastic
Super Glue was discovered while trying to make clear plastic gun ___. | sights;sight | barrels;grips;triggers;cases
Silly Putty was invented while trying to make fake ___. | rubber | chewing gum;glue;soap;leather
Chester Greenwood invented earmuffs when he was ___. | 15;fifteen | 9;12;70;82
The Rubik's Cube was invented by a professor of ___. | architecture;design;interior design | chemistry;music;history;biology
The board game Candy Land was invented for children recovering from ___. | polio | chickenpox;measles;mumps;the flu
Before it was named Twister, the game was going to be called ___. | Pretzel | Knots;Tangle;Spaghetti;Octopus
Monopoly began as The Landlord's Game, meant to show the evils of ___. | monopolies;landlords;rent;land monopolies;monopoly | gambling;debt;laziness;trains
Mr. Potato Head was the first toy ever advertised on ___. | TV;television | the radio;billboards;cereal boxes;buses
Barbie's full name is Barbara Millicent ___. | Roberts | Smith;Jones;Monroe;Carter
The Frisbee was named after a bakery whose ___ tins students tossed around. | pie;pies | cookie;cake;bread;muffin
LEGO comes from the Danish words leg godt, meaning ___. | play well | build fun;little bricks;toy box;click together
Google was first called ___. | BackRub;Back Rub | Googol;SearchMe;Gofer;LinkFinder
Amazon was first called ___. | Cadabra | Bookworm;Shelfie;Bookly;Riverbend
Nike was first called ___. | Blue Ribbon Sports | Swoosh;Track Co;Oregon Shoes;Winged Feet
Instagram began as an app called ___. | Burbn;Burbon;Bourbon | Snapr;Filtr;Pixly;Shotglass
eBay was first called ___. | AuctionWeb;Auction Web | BidBay;eAuction;TradeWeb;ShopNet
Yahoo! started out as Jerry and David's ___ to the World Wide Web. | Guide | Map;List;Road;Window
Starbucks is named after a character in the book ___. | Moby Dick;Moby-Dick | Treasure Island;Robinson Crusoe;Peter Pan;Ulysses
Haagen-Dazs ice cream was created in ___. | New York;the Bronx;Bronx;America;USA;United States;US | Denmark;Sweden;Norway;the Netherlands
The car brand ___ was named after a businessman's young daughter. | Mercedes;Mercedes-Benz | Porsche;Toyota;Audi;Lamborghini
The brand name Audi comes from the Latin word for ___. | listen;hear;hark | drive;power;speed;wheel
Volvo means I ___ in Latin. | roll | drive;steer;win;move
Adidas is named after its founder, Adolf ___ Dassler. | Adi | Addy;Dash;Ado;Didi
Pepsi's name probably comes from dyspepsia, which means ___. | indigestion;upset stomach;stomach ache;bad digestion | thirst;happiness;energy;headache
The Toyoda family changed their company name to Toyota partly because it's written with ___ strokes, a lucky number. | 8;eight | 7;3;9;4
The Q in Q-tips stands for ___. | quality | quick;quarter;queen;quilted
The K in Kmart stands for ___. | Kresge | King;Kansas;Kwik;Kentucky
The name WD-40 means Water Displacement, ___ attempt. | 40th;fortieth | 4th;400th;14th;100th
Bluetooth is named after Harald Bluetooth, a ___ king. | Danish;Viking;Scandinavian;Denmark | Welsh;Irish;Scottish;Saxon
The first computer bug was a real ___ stuck in a computer. | moth | beetle;spider;fly;cockroach
The first computer mouse was made of ___. | wood | steel;rubber;glass;bakelite
In 1993, ___ became the first video game played in space. | Tetris | Pong;Pac-Man;Super Mario;Space Invaders
Pac-Man's shape was inspired by a ___ with a slice missing. | pizza | pie;cheese wheel;cake;clock
In his first game, Mario was called ___. | Jumpman;Jump Man | Plumberman;Hammer Man;Leaper;Bricky
Mario's original job was a ___. | carpenter | plumber;baker;mechanic;miner
The Sony PlayStation started as a joint project with ___. | Nintendo | Sega;Atari;Apple;Microsoft
The first text message ever sent said ___. | Merry Christmas | Hello World;Testing;Can you read this;Happy New Year
Apple's first logo showed ___ sitting under a tree. | Isaac Newton;Newton | Adam and Eve;Steve Jobs;a worm;Johnny Appleseed
The word emoji comes from the Japanese for picture plus ___. | character;letter;written character | emotion;face;feeling;mood
Karaoke means empty ___ in Japanese. | orchestra;band | stage;voice;microphone;song
Tsunami means harbor ___ in Japanese. | wave | storm;flood;monster;wall
Alexander Graham Bell wanted people to answer the phone by saying ___. | ahoy;ahoy hoy;ahoy-hoy | greetings;hark;good day;speak
Abraham Lincoln is the only US president to hold a patent, for a device that lifts ___ over shallow water. | boats;ships;steamboats;boat | cattle;bridges;logs;wagons
As a boy, Benjamin Franklin invented ___ for swimming. | fins;swim fins;flippers;paddles;hand paddles | goggles;floaties;snorkels;caps
During World War II, chef Julia Child helped develop a ___ repellent. | shark | mosquito;snake;rat;bear
Film star Hedy Lamarr co-invented an idea later used in ___. | wifi;wi fi;bluetooth;gps;cell phones;mobile phones | microwaves;color TV;radar;lasers

# History
In 1386, a ___ was put on trial and executed in Falaise, France. | pig;sow;hog | goat;dog;bear;horse
In 1932, Australia's army fought a war against ___, and lost. | emus;emu | rabbits;kangaroos;crocodiles;cane toads
The war between Britain and Zanzibar in 1896 lasted about ___ minutes. | 38;40;45;thirty eight | 9;120;3;15
The Hundred Years' War lasted ___ years. | 116 | 99;100;101;87
A war between the Netherlands and the Isles of Scilly is said to have lasted ___ years without a single shot. | 335 | 50;100;212;400
In 1919, a flood of ___ killed 21 people in Boston. | molasses | beer;milk;maple syrup;oil
In 1814, eight people in London died in a flood of ___. | beer | gin;milk;tea;ink
Napoleon was once attacked by a horde of ___. | rabbits;bunnies;rabbit | bees;geese;cats;monkeys
Abraham Lincoln is in the National ___ Hall of Fame. | Wrestling | Chess;Cooking;Axe Throwing;Poetry
Ancient Romans sometimes used ___ as mouthwash. | urine;pee | vinegar;seawater;honey;goat milk
Pythagoras refused to eat ___. | beans;bean | bread;cheese;figs;eggs
The world's first speeding ticket, in 1896, was for going ___ miles per hour. | 8;eight | 4;12;20;30
London's first traffic light, in 1868, lasted less than a month before it ___. | exploded;blew up;burst | was stolen;fell over;sank;froze
Louis XIV became King of France at the age of ___. | 4;four | 9;12;2;16
The first passengers in a hot-air balloon, in 1783, were a sheep, a duck and a ___. | rooster;cockerel;chicken | cat;goat;pig;monkey
President Calvin Coolidge kept a pet raccoon named ___. | Rebecca | Bandit;Rocky;Martha;Mrs Mask
President Andrew Jackson's parrot was removed from his funeral for ___. | swearing;cursing;cussing | singing;laughing;screaming;crying
Peter the Great put a tax on ___. | beards;beard | hats;mustaches;shoes;windows
From 1696, England taxed ___, so people bricked them up. | windows;window | doors;stairs;statues;balconies
Roman emperor Caligula is said to have planned to make his ___ a consul. | horse | dog;cat;cook;barber
The Leaning Tower of Pisa took about ___ years to finish. | 200;199;two hundred | 30;50;12;95
Big Ben is the name of the ___. | bell;great bell | clock;tower;clock face;hour hand
The Eiffel Tower was only meant to stand for ___ years. | 20;twenty | 5;10;50;100
The Eiffel Tower can grow up to 15 ___ taller in summer as the iron expands. | centimeters;centimetres;cm | meters;feet;floors;bricks
The Statue of Liberty's official name is Liberty ___ the World. | Enlightening | Welcoming;Embracing;Guarding;Greeting
When it arrived, the Statue of Liberty was shiny ___-colored. | copper;penny;brown;bronze | gold;white;silver;blue
The Great Pyramid was the tallest human-made structure on Earth for about ___ years. | 3800;3,800;nearly 4000;4000 | 500;1000;2000;6000
The Colosseum could be flooded to stage ___. | sea battles;naval battles;boat battles;mock sea battles | swimming races;fishing contests;water polo;ice skating
Woolly mammoths were still alive when the ___ was being built. | Great Pyramid;pyramids;pyramid | Colosseum;Parthenon;Great Wall;Taj Mahal
Oxford University is older than the ___ Empire. | Aztec | Roman;Persian;Byzantine;Carthaginian
Vikings didn't actually wear ___ on their helmets. | horns;horn | feathers;spikes;wings;antlers
During World War II, Queen Elizabeth II trained as a ___. | mechanic;truck mechanic;driver;truck driver | nurse;pilot;codebreaker;radio operator
In 1952, Albert Einstein was offered the job of president of ___. | Israel | Germany;Switzerland;Austria;Poland
Isaac Newton spent years as Warden of the Royal ___. | Mint | Navy;Library;Observatory;Zoo
One of Galileo's ___ is on display in a museum in Florence. | fingers;finger;middle finger | eyeballs;ears;noses;hearts
Lord Byron kept a pet ___ at university, because dogs weren't allowed. | bear | wolf;fox;monkey;goat
Florence Nightingale carried a pet ___ in her pocket. | owl | mouse;hedgehog;squirrel;parrot
Salvador Dali was photographed walking an ___ on a leash in Paris. | anteater;ant eater | armadillo;ostrich;iguana;octopus
In the 1960s, the CIA spent millions trying to turn ___ into spies. | cats;cat | dogs;parrots;ferrets;monkeys
During World War II, the Polish army enlisted a ___ named Wojtek. | bear;brown bear | goat;dog;camel;horse
A ship's ___ called Unsinkable Sam is said to have survived three sinkings in World War II. | cat | dog;parrot;rat;goat
In World War II, the Allies fooled the enemy with inflatable ___. | tanks;tank | horses;elephants;bridges;castles
Violet Jessop survived the Titanic sinking, the Britannic sinking, and a crash of the ___. | Olympic;RMS Olympic | Lusitania;Carpathia;Queen Mary;Edmund Fitzgerald
Toilet paper was first used in ___ around the 6th century. | China | Rome;Egypt;England;Japan
Early sunglasses in China were worn by ___ to hide their expressions. | judges;judge | poker players;emperors;spies;monks
High heels were first worn by ___. | men;horse riders;riders;soldiers;cavalry;horsemen | dancers;children;sailors;nuns
A century ago, some American stores said pink was the right color for ___. | boys | weddings;funerals;grandmothers;kitchens
Before rubber erasers, people rubbed out pencil marks with ___. | bread;breadcrumbs | cheese;wax;sand;potato
Ancient Egyptians rested their heads on pillows made of ___. | stone;wood;stone or wood | feathers;straw;sand;wool
The first toilet shown on American TV appeared in 1957 on ___. | Leave It to Beaver | I Love Lucy;The Honeymooners;Lassie;Howdy Doody
During World War II, Oscar statuettes were made of ___. | plaster;painted plaster | wood;clay;tin;glass
In 1968, protesters nominated a ___ named Pigasus for US president. | pig;hog | goat;chicken;dog;horse
For 20 years, the honorary mayor of Talkeetna, Alaska, was a ___ named Stubbs. | cat | dog;moose;goat;bear
The oldest recorded joke, from ancient ___, is about a fart. | Sumer;Sumeria;Mesopotamia;Iraq | Egypt;Greece;Rome;China
In the Middle Ages, a moment was a unit of time equal to ___ seconds. | 90;ninety | 30;60;10;5
In 1950, the town of Hot Springs, New Mexico, renamed itself after a radio game show: ___. | Truth or Consequences | Wheel of Fortune;Jeopardy;Name That Tune;Double or Nothing
From 1900 to 1920, ___ was an Olympic sport. | tug of war;tug-of-war | dodgeball;pillow fighting;hopscotch;leapfrog
Between 1912 and 1948, the Olympics gave out medals for ___. | art;arts;painting;architecture;music;literature;poetry;sculpture | cooking;knitting;juggling;kite flying
In 2007, a woman named Erika married the ___. | Eiffel Tower | Berlin Wall;Statue of Liberty;Golden Gate Bridge;London Eye
The original Hollywood sign said ___. | Hollywoodland | Hollywood Hills;Holly Lodge;Hollyland;Hollywood Studios

# Science, space and the body
A day on Venus is longer than a ___ on Venus. | year | week;month;decade;century
On Venus, the Sun rises in the ___. | west | east;north;south;afternoon
On Mars, sunsets look ___. | blue;bluish | green;purple;pink;white
A day on Mars is called a ___. | sol | mar;rota;red day;sold
Mars has a volcano about ___ times taller than Mount Everest. | 3;three;2.5;two and a half | 10;20;100;50
A year on Mercury lasts just ___ Earth days. | 88;eighty eight | 12;40;150;230
The planet ___ is less dense than water. | Saturn | Jupiter;Neptune;Uranus;Mercury
The hottest planet in our solar system is ___. | Venus | Mercury;Mars;Jupiter;Neptune
Pluto takes about ___ years to go once around the Sun. | 248 | 90;165;500;1000
The name Pluto was suggested by an ___-year-old girl in England. | 11;eleven | 7;9;14;16
Uranus was first named ___, after King George III. | George's Star;Georges Star;Georgium Sidus;George;Georgian Planet | Britannia;Victoria;King's Star;Albion
Jupiter's Great Red Spot is a storm wider than ___. | Earth;the Earth | Saturn;the Sun;Neptune;Jupiter
Russia has a bigger surface area than ___. | Pluto | the Moon;Mercury;Titan;Ganymede
Australia is wider than the ___. | Moon | Mars;Mercury;Ganymede;Titan
Astronauts on the space station see about ___ sunrises a day. | 16;sixteen | 2;4;30;100
Astronauts can grow up to ___ inches taller in space. | 2;two;3;three | 6;10;12;half an inch
Astronauts struggle to ___ in space, because gas and food don't separate in their stomachs. | burp;burping;belch | sneeze;whistle;sleep;laugh
Astronauts say Moon dust smells like spent ___. | gunpowder | matches;coffee;chalk;rain
The Apollo astronauts left ___ on the Moon so scientists can measure exactly how far away it is. | mirrors;mirror;reflectors;retroreflectors | rulers;flags;clocks;cameras
The Moon moves about ___ centimeters farther from Earth every year. | 4;3.8;four | 10;1;50;25
Alan Shepard hit two ___ on the Moon. | golf balls;golf ball | baseballs;tennis balls;frisbees;rocks
The Apollo 11 crew couldn't get life insurance, so they signed ___ for their families to sell. | autographs;envelopes;covers;postal covers | wills;poems;flags;contracts
The first living things sent into space and brought back safely, in 1947, were ___. | fruit flies;flies;fruit fly | mice;frogs;spiders;worms
In 1968, the first animals to fly around the Moon and return were two ___. | tortoises;turtles | dogs;monkeys;cats;mice
Felicette, who flew in 1963, was the first ___ in space. | cat | rabbit;rat;ferret;guinea pig
Ham, who flew into space in 1961, was a ___. | chimpanzee;chimp | dog;rhesus monkey;gorilla;pig
The Voyager probes each carry a golden ___. | record;disc;phonograph record | plaque;map;coin;key
There are more trees on Earth than ___ in the Milky Way. | stars | ants on Earth;cells in your body;raindrops in a storm;grains of sand on Earth
Hawaii is moving toward ___ by a few centimeters a year. | Japan;Asia | California;Alaska;Australia;Mexico
The largest desert in the world is ___. | Antarctica | the Sahara;the Gobi;Australia;the Arabian
The tallest mountain from base to peak is ___. | Mauna Kea | Everest;K2;Denali;Kilimanjaro
A light-year is a unit of ___. | distance;length | time;brightness;speed;age
Diamonds can ___ if you heat them enough in air. | burn;catch fire;catch on fire | melt;explode;turn to glass;evaporate
The smell of rain on dry ground is called ___. | petrichor | geosmin;aquascent;rainmusk;ozonia
Falling raindrops aren't teardrop-shaped. They look more like ___. | hamburger buns;buns;burger buns;jelly beans;beans | footballs;eggs;stars;coins
An average fluffy cloud weighs about as much as 100 ___. | elephants;elephant | cars;pianos;cows;school buses
Bananas are slightly ___ because they contain potassium. | radioactive | magnetic;electric;toxic;explosive
A snowflake that fell in Montana in 1887 was reported to be ___ inches wide. | 15;fifteen | 3;6;9;24
According to Charles Darwin, humans are the only animals that ___. | blush;blushing | laugh;dance;cry;lie
The ___ bone, in your throat, is the only bone not connected to any other bone. | hyoid | vocal;glottal;uvular;tracheal
Babies are born with kneecaps made of ___. | cartilage;gristle | fat;jelly;skin;rubber
Babies are born with about ___ bones. | 300;270;three hundred | 100;150;206;500
The human body has enough iron in it to make a small ___. | nail | spoon;key;horseshoe;fork
Your funny bone is actually a ___. | nerve | tendon;muscle;vein;ligament
The hardest substance in your body is your tooth ___. | enamel | root;crown;dentin;pulp
The smallest bone in your body is in your ___. | ear | toe;nose;finger;throat
Humans and giraffes have the same number of ___ bones. | neck | leg;toe;finger;rib
Sneezing when you look at bright light is called the ___ syndrome. | ACHOO | SNEEZE;BLINK;SUNNY;BRIGHT
Charles Osborne had the hiccups for ___ years. | 68;sixty eight | 12;40;7;25

# Words and names
The dot over a lowercase i or j is called a ___. | tittle | jot;speck;dimple;pip
The plastic tip on the end of a shoelace is called an ___. | aglet | eyelet;lacelet;tippet;nib
The # symbol is also called an ___. | octothorpe;octothorp | octagram;gridiron;latticemark;quadrigram
The word nerd first appeared in print in a 1950 book by ___. | Dr. Seuss;Dr Seuss;Seuss | Mark Twain;JRR Tolkien;Roald Dahl;Charles Schulz
The word robot comes from a Czech word meaning ___. | forced labor;forced labour;labor;labour;work;drudgery;servitude;hard work;slave | metal man;puppet;iron friend;clockwork
Quarantine comes from the Venetian word for ___, the number of days ships had to wait. | forty;40 | twenty;thirty;fourteen;seven
The word muscle comes from the Latin for little ___. | mouse | rope;snake;fish;worm
The word disaster comes from the Italian for bad ___. | star | luck;weather;wind;omen
The word clue comes from clew, a ball of ___. | thread;yarn;string;wool | clay;wax;paper;light
Goodbye is a short form of God be ___. | with you;with ye | blessing you;good to you;by you;before you
When it first came into English, nice meant ___. | silly;foolish;stupid;ignorant;simple | kind;rich;holy;quiet
Awful used to mean ___. | awe inspiring;full of awe;awesome;worthy of awe;inspiring awe | tiny;careless;smelly;heavy
Silly once meant ___. | happy;blessed;lucky;innocent;holy | angry;clumsy;sleepy;rich
The word shampoo comes from a Hindi word meaning to ___. | massage;press;knead | wash;clean;foam;rinse
The word avatar comes from a Sanskrit word meaning ___. | descent;coming down | spirit;mask;mirror;second self
The word pajamas comes from words meaning ___ garment. | leg | night;sleep;loose;silk
The word hazard probably comes from an Arabic word for ___. | dice;die | danger;fire;snake;poison
The word magazine first meant a ___. | storehouse;warehouse;store;storeroom | picture book;gossip;printing press;newsletter
The word clock comes from an old word for ___. | bell | tick;wheel;sun;hour
The word window comes from Old Norse for wind ___. | eye | door;gap;gate;mouth
The word lord comes from an Old English word meaning loaf ___. | keeper;guardian;ward;warden | maker;eater;giver;baker
Hippopotamus means river ___ in Greek. | horse | pig;cow;giant;monster
The name porcupine comes from words meaning spiny ___. | pig;pork;hog | hedgehog;cat;rat;mouse
Aardvark comes from Afrikaans for earth ___. | pig | digger;bear;eater;dog
Dinosaur means terrible ___. | lizard | dragon;giant;bird;monster
Orangutan means person of the ___ in Malay. | forest;jungle;woods | mountains;river;swamp;night
The word gorilla comes from a Greek word for a tribe of hairy ___. | women | men;giants;monkeys;hunters
The name penguin was first used for a different bird, the ___. | great auk;auk | puffin;albatross;pelican;dodo
Chameleon comes from Greek for ground ___. | lion | snake;dragon;frog;crawler
Platypus means flat ___. | foot;feet | nose;beak;tail;face
Vanilla comes from the Spanish for little ___. | pod;sheath;case | flower;sweet;cloud;bud
Spaghetti means little ___ in Italian. | strings;string;twine;cords | worms;hairs;sticks;snakes
The cappuccino is named after ___. | monks;friars;capuchins;capuchin friars;capuchin monks | monkeys;sailors;nuns;bakers
Pianoforte, the piano's full name, means ___. | soft loud;soft and loud;soft-loud;quiet loud | little harp;hammer box;king of keys;bright strings
Kindergarten means children's ___ in German. | garden | house;school;room;playground
The S in Harry S. Truman stands for ___. | nothing;none;no name | Samuel;Stephen;Simon;Sherman
The D in D-Day stands for ___. | day | deliverance;doom;destination;decision
Bookkeeper is one of the very few English words with three ___ in a row. | double letters;pairs of double letters;doubles;double letter | vowels;silent letters;consonants;syllables
The only letter that doesn't appear in any US state's name is ___. | Q | X;Z;J;K
The only US state whose name has one syllable is ___. | Maine | Utah;Ohio;Iowa;Texas
The longest one-word place name in Wales has ___ letters. | 58;fifty eight | 30;42;71;85
Pride and Prejudice was first titled ___. | First Impressions | Second Chances;The Bennet Sisters;Mr Darcy;A Proud Man
Mary Shelley started writing Frankenstein for a ___ contest with friends. | ghost story;ghost stories;horror story;scary story | poetry;chess;swimming;painting
Dr. Seuss wrote Green Eggs and Ham using just ___ different words. | 50;fifty | 100;26;75;200
In 1939, Ernest Vincent Wright wrote a 50,000-word novel without the letter ___. | E | A;S;T;O
Winnie-the-Pooh was named after a bear called Winnipeg and a ___ called Pooh. | swan | cat;dog;duck;teddy
Mickey Mouse was almost named ___ Mouse. | Mortimer | Marty;Morris;Melvin;Max
In his first cartoon, Tom the cat was called ___. | Jasper | Felix;Oscar;Thomas;Buster
Kermit the Frog's first body was made from his creator's mother's old ___. | coat;green coat | dress;curtains;scarf;sweater
The lightsaber hum was made by mixing the sound of an old TV with a ___. | film projector;projector;movie projector | vacuum cleaner;fridge;microwave;hair dryer
The Beatles' song Yesterday was first called ___. | Scrambled Eggs | Breakfast Blues;Sunday Morning;Lonely Toast;Bacon Toast
Happy Birthday to You started out as a song called ___ to All. | Good Morning | Good Night;Cheers;Hello;Best Wishes
Freddie Mercury was born ___ Bulsara. | Farrokh;Farrokh Bulsara | Fred;Faisal;Farhan;Ferdinand
Elton John was born Reginald ___. | Dwight;Kenneth Dwight | Johnson;Elton;Wright;Bishop
Lady Gaga took her stage name from a song by ___. | Queen | The Beatles;ABBA;Madonna;Prince
Ringo Starr was born Richard ___. | Starkey | Ringer;Starling;Walker;Rockwell
Bob Dylan was born Robert ___. | Zimmerman | Dillon;Smith;Thomas;Cohen
The Rolling Stones named themselves after a song by ___. | Muddy Waters | Bob Dylan;Chuck Berry;Elvis;Buddy Holly
An organ piece by John Cage, playing very slowly in a German church, is set to end in the year ___. | 2640 | 2100;3000;2500;2222
Greece's national anthem has ___ verses. | 158 | 12;40;99;365
The national anthem of ___ has no official words. | Spain | Italy;Portugal;Greece;France
In Sesame Street's first season, Oscar the Grouch was ___. | orange | purple;blue;red;yellow
Cookie Monster has said his real name is ___. | Sid | Chip;Gus;Bert;Moe
Big Bird is ___ feet tall. | 8;eight;8 feet 2 | 6;10;12;7
Mister Rogers' famous cardigans were knitted by his ___. | mother;mom;mum | wife;grandma;aunt;neighbor
Matt Groening named most of the Simpson family after his own ___. | family;relatives | neighbors;teachers;pets;friends
The snow in The Wizard of Oz was made of ___. | asbestos | cornflakes;sugar;soap;feathers
The blood in the shower scene of Psycho was ___. | chocolate syrup;chocolate;chocolate sauce;Bosco | ketchup;cherry juice;paint;wine
The Lion King's working title was ___. | King of the Jungle | Pride Rock;Simba;Circle of Life;Hakuna Matata
Before he was famous, Harrison Ford worked as a ___. | carpenter | plumber;chef;bus driver;lifeguard
Before acting, Danny DeVito worked as a ___. | hairdresser;hair stylist;beautician;hairstylist | butcher;taxi driver;jockey;magician
Sylvester Stallone once worked cleaning the ___ cages at a zoo. | lion | monkey;snake;bird;elephant
Brad Pitt once worked dressed up as a giant ___ for a restaurant. | chicken | hot dog;taco;burger;pizza slice
Before acting, Steve Buscemi worked as a ___. | firefighter;fireman | police officer;plumber;mortician;mailman
Agatha Christie trained as a ___, which taught her all about poisons. | pharmacist;apothecary;dispenser;chemist;pharmacy assistant | doctor;detective;lawyer;botanist

# Places and customs
The country with the most time zones is ___. | France | Russia;the United States;China;Canada
China is wide enough for five time zones, but the whole country uses ___. | one;1;a single;just one;one time zone | five;three;four;two
___ has more ancient pyramids than Egypt. | Sudan | Mexico;Peru;Guatemala;China
___ is both the westernmost and the easternmost US state. | Alaska | Hawaii;Maine;Florida;Washington
The city of ___, Nevada, is farther west than Los Angeles. | Reno | Las Vegas;Henderson;Boulder City;Elko
___ is the only country whose flag isn't a rectangle. | Nepal | Bhutan;Switzerland;Tibet;Qatar
The flag of Mozambique has a picture of an ___ on it. | AK-47;AK47;rifle;gun;assault rifle;Kalashnikov | anchor;axe;arrow;owl
The Philippine flag is flown upside down, red side up, during ___. | war;wartime;a war;times of war | elections;holidays;storms;funerals
Bhutan measures its success by Gross National ___. | Happiness | Kindness;Harmony;Wellbeing;Smiles
In Singapore, it's against the law to sell ___. | chewing gum;gum | lollipops;balloons;crayons;hot dogs
In France, you can legally marry someone who is ___. | dead;deceased | asleep;imaginary;a robot;a tree
In Denmark, people still single on their 25th birthday get showered with ___. | cinnamon | glitter;confetti;rice;salt
At a festival in Spain, men dressed as devils jump over ___. | babies;baby;infants | bulls;goats;cars;barrels
Every year, Lopburi in Thailand throws a huge feast for ___. | monkeys;monkey;macaques | elephants;cats;dogs;crocodiles
Finland hosts the world championship in ___ carrying. | wife;wives | husband;grandma;boss;log
Every year in Finland, people compete in the Air ___ World Championships. | Guitar | Drum;Piano;Violin;Kiss
Every spring in Gloucestershire, England, people chase a rolling ___ down a steep hill. | cheese;wheel of cheese;cheese wheel | barrel;pumpkin;pie;tire
Wales hosts the World ___ Snorkelling Championships. | Bog | Puddle;Pond;Ditch;Canal
In Japan, some farmers grow ___ watermelons. | square;cube shaped;cubic;cube | blue;seedless;tiny;striped
Okunoshima, a little island in Japan, is overrun with friendly ___. | rabbits;bunnies;rabbit | cats;deer;monkeys;turtles
In Nara, Japan, many deer ___ to people for crackers. | bow;bowing;nod | wink;wave;purr;dance
Jousting is the official state sport of ___. | Maryland | Texas;Kentucky;Virginia;Montana
The official state vegetable of Oklahoma is the ___. | watermelon | corn;potato;okra;pumpkin
Utah's official state snack is ___. | Jell-O;Jello;jelly;gelatin | fry sauce;popcorn;pretzels;scones
Arizona's official state neckwear is the ___. | bolo tie;bolo | bandana;bow tie;cravat;scarf
There's a village in Norway named ___, and it freezes over every winter. | Hell | Frost;Ice;Doom;Snow
The town of Boring, Oregon, is twinned with Dull in Scotland and ___ in Australia. | Bland | Dreary;Plain;Meh;Drab
There is a town called Batman in ___. | Turkey | England;Iran;Iraq;Canada
There's a town called Santa Claus in ___. | Indiana | Alaska;Finland;Canada;Maine
Canada has more ___ than the rest of the world put together. | lakes;lake | moose;geese;glaciers;hockey rinks
There are no ___ in Iceland. | mosquitoes;mosquitos;mosquito | cats;sheep;horses;cars
The country with the most islands is ___. | Sweden | Indonesia;the Philippines;Greece;Japan
Venice is built on millions of wooden ___. | piles;stakes;posts;logs;poles;pillars | boats;barrels;bricks;rafts
In a 2003 study, scientists found that Kansas is flatter than a ___. | pancake | pizza;tortilla;table;board
Monaco is smaller than New York's ___. | Central Park | Times Square;Wall Street;Grand Central;Liberty Island
The cash machines in Vatican City offer instructions in ___. | Latin | Greek;Hebrew;Aramaic;Esperanto
The game Snakes and Ladders comes from ___. | India | China;Egypt;England;Persia
The king of hearts is the only king in a deck of cards without a ___. | mustache;moustache | crown;cape;sword;ring
Olympic gold medals are mostly made of ___. | silver | bronze;copper;brass;tin
The first basketball hoops were ___ baskets. | peach | apple;laundry;bread;fishing
A regulation baseball has exactly ___ double stitches. | 108 | 88;100;120;64
Volleyball was first called ___. | mintonette | netball;handbounce;skyball;palmball
NFL footballs are nicknamed pigskins, but they're made of ___. | cowhide;cow;cow leather;leather;cow skin | goat;kangaroo;deer;rubber
Ice hockey pucks are ___ before a game so they bounce less. | frozen;chilled;cooled;iced;put in a freezer | weighed;polished;blessed;waxed
`;

/** Parsed facts: { text, answer, accept: [answers], house: [fakes] }. */
export const FACTS = RAW.split('\n')
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#'))
  .map((line) => {
    const [text, answers, fakes] = line.split(' | ');
    const accept = answers.split(';').map((s) => s.trim()).filter(Boolean);
    return { text: text.trim(), answer: accept[0], accept, house: fakes.split(';').map((s) => s.trim()).filter(Boolean) };
  });

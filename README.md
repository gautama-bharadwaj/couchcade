# Couchcade

Party games on the big screen, with your phone as the controller. Any computer connected to the TV (or any big screen with a browser) shows the game; phones on the same Wi-Fi join by scanning a QR code. Nobody installs anything on their phone, there are no accounts, and when you run it yourself nothing goes over the internet.

<p align="center">
  <img src="docs/screenshots/lobby-tv.webp" alt="The Couchcade lobby on the TV: the game picker, the players and a QR code to join" width="640">
  <img src="docs/screenshots/lobby-phone.webp" alt="The host's phone picking a game" height="360">
</p>

Twenty-one games for 2 to 10 players (some work solo), from card and board games played on your phone's screen to joystick brawlers. Bots can fill any empty seats. It runs on macOS, Windows and Linux, from a download, `npx couchcade`, Docker or the source.

No computer to set up? Open [couchcade.app](https://couchcade.app) in the browser of a TV, laptop or iPad everyone can see, and host a game there. Phones join by scanning its QR code or typing its room code, on any network.

Every game has its own page with a short clip from the real game and how to play: click its name below.

**Contents:** [Games](#games) · [Run it](#run-it) · [Playing](#playing) · [Troubleshooting](#troubleshooting) · [Contributing](CONTRIBUTING.md)

## Games

The game picker has two tabs. **Board & Card** games are turn-based: your hand, your secret role or your vote is on your phone, and the table is on the TV. **Arcade** games are real-time: your phone becomes a joystick and buttons.

### Board & Card

#### [Shed!](docs/games/shed.md) · 2–8 players
A suit-matching card game with four suits: Sun, Leaf, Ember and Moon. Your hand is on your phone: match the top card's suit or number, use Skip, Reverse, +2, Wilds and Storm +4, play a Swap to trade hands with anyone, stack +2s and +4s to pass the penalty along, and tap **Shed!** before someone catches you. [Watch it and see how to play →](docs/games/shed.md)

<p>
  <img src="docs/screenshots/shed-tv.webp" alt="Shed! on the TV" width="560">
  <img src="docs/screenshots/shed-phone.webp" alt="Shed! hand on a phone" height="315">
</p>

#### [Live Wire](docs/games/fuse.md) · 2–8 players
A push-your-luck card game in a fireworks workshop. Play cards, then draw from the crate; draw a Bomb and you're out, unless you douse it with a Bucket (and secretly hide it back in the crate) or cut the right one of three wires. Peek, nudge, skip and pass the trouble along with 12 kinds of card. The TV shows the odds of a Bomb and a burning fuse as the turn timer. Last one standing wins. [Watch it and see how to play →](docs/games/fuse.md)

<p>
  <img src="docs/screenshots/fuse-tv.webp" alt="Live Wire on the TV" width="560">
  <img src="docs/screenshots/fuse-phone.webp" alt="A Live Wire hand on a phone" height="315">
</p>

#### [Midnight Gala](docs/games/gala.md) · 4–8 players
Hidden roles in a mansion. Secret Thieves steal gems at night; everyone picks a room, compares alibis and evidence in the morning, and votes someone out. Roles: Thief, Detective, Bodyguard (5+), Gossip (6+) and Guest. [Watch it and see how to play →](docs/games/gala.md)

<p>
  <img src="docs/screenshots/gala-tv.webp" alt="Midnight Gala on the TV: a vote reveals the Detective" width="560">
  <img src="docs/screenshots/gala-phone.webp" alt="Voting on a phone in Midnight Gala" height="315">
</p>

#### [Tint & Tell](docs/games/tint.md) · 3–10 players
A color-clue game around a big color wheel. The Teller picks a secret swatch and gives a one-word clue (no color names); everyone pins a guess on their phone's wheel. Then a two-word clue, and a chance to move. Closer pins score more, and the Teller scores the best guess. [Watch it and see how to play →](docs/games/tint.md)

<p>
  <img src="docs/screenshots/tint-tv.webp" alt="Tint & Tell on the TV" width="560">
  <img src="docs/screenshots/tint-phone.webp" alt="Placing a pin on the color wheel on a phone" height="315">
</p>

#### [Dragon Hoard](docs/games/hoard.md) · 4–10 players in two teams, or 2–3 co-op
A team word-clue game. 25 words on the TV each hide an Ember gem, a Frost gem, dust or the sleeping dragon. Each team's Keeper sees the key on their phone and gives one word and a number ("ocean 3"); teammates talk it over and vote on their phones. Find all your gems first, and don't wake the dragon. 1,628 words, and no word comes back until the whole list has been dealt. [Watch it and see how to play →](docs/games/hoard.md)

<p>
  <img src="docs/screenshots/hoard-tv.webp" alt="Dragon Hoard on the TV" width="560">
  <img src="docs/screenshots/hoard-phone.webp" alt="Voting for a word on a phone in Dragon Hoard" height="315">
</p>

#### [Tune In](docs/games/tunein.md) · 3–10 players, co-op
A radio-dial guessing game. Each card is a band between two opposites (Bland ↔ Spicy) with a secret station on it. The DJ gives a clue; everyone drags their own needle, and the cream Crowd needle on the TV shows everyone's average, so talk it out. 423 original cards. [Watch it and see how to play →](docs/games/tunein.md)

<p>
  <img src="docs/screenshots/tunein-tv.webp" alt="Tune In on the TV" width="560">
  <img src="docs/screenshots/tunein-phone.webp" alt="Tuning the dial on a phone" height="315">
</p>

#### [Tidewake](docs/games/tidewake.md) · 2–6 players
An island trading board game. Settle a volcanic island that grows Driftwood, Coconut, Fish, Shell and Stone; roll, collect, trade with each other or the bank, and build Trails, Huts and Lighthouses from a map on your phone. Roll a 7 and the volcano erupts. The island is shuffled every game. First to 8 points. [Watch it and see how to play →](docs/games/tidewake.md)

<p>
  <img src="docs/screenshots/tidewake-tv.webp" alt="Tidewake on the TV" width="560">
  <img src="docs/screenshots/tidewake-phone.webp" alt="Choosing where to build on a phone in Tidewake" height="315">
</p>

#### [Dive Log](docs/games/deepdive.md) · 2 players
A two-player card game across five dive sites: Coral Reef, Kelp Forest, Shipwreck, Ice Caves and The Abyss. Play numbered cards on your side of a site, always deeper (each card higher than the last), or discard them for your rival to pick up. Every dive you start costs 20 points, so only start the ones you can finish; Treasure Maps played first double or triple a dive, losses too. Three rounds, highest total wins. [Watch it and see how to play →](docs/games/deepdive.md)

<p>
  <img src="docs/screenshots/deepdive-tv.webp" alt="Dive Log on the TV: five dive sites with both players' dives" width="560">
  <img src="docs/screenshots/deepdive-phone.webp" alt="A Dive Log hand on a phone" height="315">
</p>

#### [Bazaar](docs/games/bazaar.md) · 2 players
A trading duel between two merchants at one market. On your turn take a good, take all the bullock carts, swap cards with the market, or sell a set of one good for coins: the first sales of each good pay the most, and big sets earn bonus coins. Whoever has more bullock carts earns a bonus too. Win two rounds to win the bazaar. [Watch it and see how to play →](docs/games/bazaar.md)

<p>
  <img src="docs/screenshots/bazaar-tv.webp" alt="Bazaar on the TV" width="560">
  <img src="docs/screenshots/bazaar-phone.webp" alt="Picking cards to sell on a phone in Bazaar" height="315">
</p>

#### [Fox in the Henhouse](docs/games/henhouse.md) · 5–10 players
A hidden-team voting game. Most of you are hens; a few are foxes in chicken suits, and one is the Boss Fox. Each round the Rooster picks a Keeper and everyone votes on the pair. The Rooster draws three cards, secretly tosses one and passes two; the Keeper plays one, an Egg for the nest or a Tunnel under the fence, and then both say what they saw (foxes fib). Five eggs or chasing off the Boss Fox wins for the hens; six tunnels, or the Boss Fox voted in as Keeper after three, wins for the foxes. Tunnels give the Rooster powers: peek, sniff out a team, pick the next Rooster, or chase someone out. [Watch it and see how to play →](docs/games/henhouse.md)

<p>
  <img src="docs/screenshots/henhouse-tv.webp" alt="Fox in the Henhouse on the TV: the nest, the fence and the coop on its perch" width="560">
  <img src="docs/screenshots/henhouse-phone.webp" alt="Tossing one of three cards on a phone in Fox in the Henhouse" height="315">
</p>

#### [Wreckers](docs/games/wreckers.md) · 5–10 players
Hidden loyalties at a lighthouse. Most of you are Keepers; two or three are secret Wreckers who know each other. Each night the Captain picks a crew, everyone votes Aye or Nay on their phone, and the crew secretly lights the lamp or douses it: one douse (two on the fourth ship with 7 or more) and the ship hits the rocks. Three ships home safe and the Keepers win; three wrecks, or five crews turned down in a row, and the Wreckers win. One Keeper is the Lookout, who knows the Wreckers, but if the Keepers win the Wreckers' Ringleader gets one guess at the Lookout to steal it. [Watch it and see how to play →](docs/games/wreckers.md)

<p>
  <img src="docs/screenshots/wreckers-tv.webp" alt="Wreckers on the TV: the crew's cards turn over and a ship hits the rocks" width="560">
  <img src="docs/screenshots/wreckers-phone.webp" alt="Choosing to light or douse the lamp on a phone in Wreckers" height="315">
</p>

#### [Open Mic](docs/games/openmic.md) · 4–10 players
A comedy club of funny answers. Everyone gets two prompts on their phone ("A terrible name for a hair salon") and types the funniest answer they can. Each prompt goes to two players, and their answers face off on the TV with no names on them while everyone else votes. Every vote scores; take every vote for a Mic Drop. Round 2 is worth double, and the final round, The Encore, has everyone answer the same prompt for triple points. 580 prompts, never repeated until they've all been played. [Watch it and see how to play →](docs/games/openmic.md)

<p>
  <img src="docs/screenshots/openmic-tv.webp" alt="Open Mic on the TV: two answers on cue cards and the votes for each" width="560">
  <img src="docs/screenshots/openmic-phone.webp" alt="Voting for the funnier answer on a phone in Open Mic" height="315">
</p>

#### [Doodle Post](docs/games/doodle.md) · 4–10 players
A drawing-and-guessing relay. Everyone picks a secret word for their own sketchbook; then the books go round the table. Draw the word on your phone, the next player writes what they think your drawing shows, the next draws that guess, and so on, each seeing only the page before theirs. At the end the TV opens the mail: every book, page by page, so you see what your word turned into. Matching guesses score for the guesser and the artist, and everyone votes for the best page in each book. [Watch it and see how to play →](docs/games/doodle.md)

<p>
  <img src="docs/screenshots/doodle-tv.webp" alt="Doodle Post on the TV: a book's drawing and the guess after it" width="560">
  <img src="docs/screenshots/doodle-phone.webp" alt="Drawing a word on a phone in Doodle Post" height="315">
</p>

#### [Tall Tales](docs/games/tales.md) · 3–10 players
A bluffing trivia game. The TV shows a strange but true fact with a word missing ("A group of flamingos is called a ___"). Everyone types a fake answer that sounds true; then all the fakes go up with the real one, and everyone picks the one they believe. 1,000 points for finding the truth, 500 for every friend your fake fools. Over 400 original facts. [Watch it and see how to play →](docs/games/tales.md)

<p>
  <img src="docs/screenshots/tales-tv.webp" alt="Tall Tales on the TV: the true answer stamped on the corkboard" width="560">
  <img src="docs/screenshots/tales-phone.webp" alt="Picking the answer you believe on a phone in Tall Tales" height="315">
</p>

#### [Gatecrasher](docs/games/crasher.md) · 4–10 players
A word-bluffing party game. The TV shows tonight's party theme ("Things that happen at 3 a.m.") and a guest list of twelve things that fit it. Everyone's invitation names one as the secret, except the gatecrasher's, which is blank. Take turns giving one word that fits the secret, then vote on who's bluffing; a caught gatecrasher still gets one guess at the secret. 33 original party themes. [See how to play →](docs/games/crasher.md)

<p>
  <img src="docs/screenshots/crasher-tv.webp" alt="Gatecrasher on the TV: the guest list and everyone's one-word clues" width="560">
  <img src="docs/screenshots/crasher-phone.webp" alt="Voting for the gatecrasher on a phone" height="315">
</p>

#### [Rajdhani](docs/games/rajdhani.md) · 2–5 players
Link India by rail. The TV shows the whole country, from Srinagar and Amritsar down to Kochi and Kanyakumari, from Bhuj in the west to Guwahati and Imphal in the east, with six train lines between its cities. Collect line cards (a Tatkal card stands in for any line), then lay your train coaches on a route by paying cards of its line; longer routes score far more. Your phone holds your secret trips, like Delhi to Kolkata: join both cities with your own routes by the end to score them, or lose their points. The longest unbroken line earns 10 more. [Watch it and see how to play →](docs/games/rajdhani.md)

<p>
  <img src="docs/screenshots/rajdhani-tv.webp" alt="Rajdhani on the TV: a rail map of India with routes being built" width="560">
  <img src="docs/screenshots/rajdhani-phone.webp" alt="A Rajdhani hand, trips and the map on a phone" height="315">
</p>

### Arcade

In every arcade game the phone is a controller: drag anywhere on the left half to move, and tap the buttons on the right. Turn the phone sideways.

<p align="center"><img src="docs/screenshots/arcade-phone.webp" alt="The phone as a controller: a joystick area and two buttons" width="480"></p>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/stickup-tv.webp" alt="Stickup on the TV"><br><b><a href="docs/games/stickup.md">Stickup</a></b> · 2–8 players<br>A side-view stick-figure brawl. Grab weapons that parachute in (bat, pistol, shotgun, grenades, railgun) across Rooftops, a Factory and a Lava Pit. First to 5 rounds.</td>
    <td width="50%"><img src="docs/screenshots/bumper-tv.webp" alt="Bumper Arena on the TV"><br><b><a href="docs/games/bumper.md">Bumper Arena</a></b> · 1–8 players<br>Dash into each other and shove everyone off a shrinking platform. Last one on wins the round; first to 3.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/sumo-tv.webp" alt="Sumo Spin on the TV"><br><b><a href="docs/games/sumo.md">Sumo Spin</a></b> · 1–8 players<br>Push everyone off a spinning, tilting ring. Hold to charge a lunge, and dodge at the last moment to send the lunger stumbling.</td>
    <td><img src="docs/screenshots/potato-tv.webp" alt="Hot Potato Pileup on the TV"><br><b><a href="docs/games/potato.md">Hot Potato Pileup</a></b> · 2–8 players<br>Someone always holds a ticking bomb with a secret fuse. Tackle to pass it, hop to dodge, and don't be holding it when it blows.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/pillowfort-tv.webp" alt="Pillow Fort Siege on the TV"><br><b><a href="docs/games/pillowfort.md">Pillow Fort Siege</a></b> · 2–8 players in two teams<br>Build a cushion fort around your teddy bear, then lob pillows to knock down the other team's walls and bonk their teddy.</td>
    <td valign="top"><b>Sandbox</b> · 1–8 players<br>Steer a dot around. Handy for checking that every phone connects and for measuring lag.</td>
  </tr>
</table>

## Run it

Pick whichever way of starting it suits you; all of them run a small server on that computer and show you where to point the TV and the phones.

### Download (easiest)

Get the file for your computer from the [Releases page](https://github.com/gautama-bharadwaj/couchcade/releases/latest):

| Computer | File | Then |
| --- | --- | --- |
| Mac with Apple silicon (M1 or newer) | `Couchcade-macos-arm64.zip` | Unzip and open **Couchcade.app**. |
| Windows | `Couchcade-windows-x64.exe` | Double-click it. A console window shows the addresses; close it to stop. |
| Linux (x64, or arm64 such as a 64-bit Raspberry Pi) | `couchcade-linux-x64` / `couchcade-linux-arm64` | `chmod +x couchcade-linux-*` and run it. |

The app opens the TV page in your default browser by itself. The downloads aren't signed yet, so the first launch needs one extra click; see [Unsigned downloads](#unsigned-downloads). On a Mac, Couchcade lives in the menu bar while it runs: click the game controller icon at the top right of the screen for the phone address, **Open TV Page** to bring the TV page back, **Copy Phone Link**, and **Quit Couchcade** to stop it. On an Intel Mac, use `npx` or run it from source.

### With Node.js: `npx couchcade`

Any computer with [Node.js](https://nodejs.org) 20 or newer can run:

```bash
npx couchcade          # add --open to open the TV page in your browser
```

### From source

```bash
git clone https://github.com/gautama-bharadwaj/couchcade.git
cd couchcade
npm install
npm run dev            # restarts automatically when you edit server files
```

`npm start` runs it without the auto-restart and takes the options below (`npm start -- --open`).

### Docker

```bash
docker build -t couchcade .
docker run --rm -p 3000:3000 -e HOST_IP=192.168.1.50 couchcade   # HOST_IP = this computer's LAN address
docker run --rm --network host couchcade                         # Linux only: finds the address itself
```

Phones can't reach a container's own address, so with `-p` the QR code needs `HOST_IP`. With `--network host` (Linux) the container uses the host's network and finds the right address itself.

To keep it running on a server, use `docker compose up -d` with the included `docker-compose.yml`; see [Home server](#home-server-ubuntu-or-any-linux).

### Home server (Ubuntu or any Linux)

Couchcade can run all the time on a home server, so nobody has to start it before game night. The server needs no screen: the TV (a smart TV's browser, a streaming stick with a browser, or a laptop plugged into the TV) opens the server's address, and phones scan the QR code as usual. The server has to be on the same network as the phones.

**With Docker** (easiest to update):

```bash
git clone https://github.com/gautama-bharadwaj/couchcade.git
cd couchcade
docker compose up -d --build       # starts now and after every reboot
docker compose logs                # shows the TV and phone addresses
```

To update: `git pull && docker compose up -d --build`. The compose file uses the host's network, so the QR code shows the server's own LAN address (192.168.x.x or similar) and phones connect straight to it. If the code shows the wrong address, set `HOST_IP` in `docker-compose.yml`.

**Without Docker** (systemd): use the Linux download, which includes everything it needs.

```bash
# x64; use couchcade-linux-arm64 on an ARM server or Raspberry Pi
sudo curl -L -o /usr/local/bin/couchcade https://github.com/gautama-bharadwaj/couchcade/releases/latest/download/couchcade-linux-x64
sudo chmod +x /usr/local/bin/couchcade
sudo curl -L -o /etc/systemd/system/couchcade.service https://raw.githubusercontent.com/gautama-bharadwaj/couchcade/main/deploy/couchcade.service
sudo systemctl daemon-reload
sudo systemctl enable --now couchcade
journalctl -u couchcade -n 20      # shows the TV and phone addresses
```

To update, download the binary again and `sudo systemctl restart couchcade`. If the server has Node.js 20 or newer, `sudo npm install -g couchcade` works too: point `ExecStart` in the service file at the path `command -v couchcade` prints. (Ubuntu's own `nodejs` package is too old on 24.04 and earlier; use [NodeSource](https://github.com/nodesource/distributions) or the download.)

**Then:**

- On the TV, open `http://<server address>:3000/tv` and press **F** for full screen; press any key or click once so the browser allows sound. Find the server's address with `hostname -I` (the first one is usually it). Giving the server a fixed address in your router's DHCP settings keeps this URL the same, so the TV can bookmark it.
- If the server runs a firewall: `sudo ufw allow 3000/tcp`.
- Both setups use port 3000 exactly, so the address never moves; change `PORT` / `--port` if something else uses it.

### Play from anywhere: a link instead of an install

With a home server that's always on, friends don't need to install anything either. Give them a link like `https://play.example.com/tv`: they open it on an iPad, a laptop or a smart TV's browser, and that screen becomes the TV with its own QR code for their phones. Several groups can play at the same time, each in its own **room**: every TV page gets a 4-letter room code, its QR code carries it, and phones only ever see their own room. Players on your own Wi-Fi still get the server's LAN address in the QR code, so local play doesn't go through the internet. The bare link (`https://play.example.com`) opens a landing page with two choices: **Host on this screen** and **Join a game** with a box for the room code.

This uses a free [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/get-started/): the server makes an outgoing connection to Cloudflare, so there are no ports to open on your router, your home IP address stays private, and the link gets a real https certificate. You need a domain name on Cloudflare (about $10 a year for a `.com`). Plan on half an hour.

1. **Get a domain.** The simplest is to buy one from [Cloudflare Registrar](https://www.cloudflare.com/products/registrar/) (sold at cost; sign up for a free Cloudflare account first). A domain you already own elsewhere works too: add it to Cloudflare (free plan) and change its nameservers at your registrar to the two Cloudflare shows you.
2. **Create the tunnel.** In the [Cloudflare dashboard](https://dash.cloudflare.com/), go to **Networking > Tunnels > Create Tunnel**, name it `couchcade`, pick **Debian** and your server's architecture (usually 64-bit), and run the commands it shows on the server. They install `cloudflared` and start it as a service (`sudo cloudflared service install <token>`), so the tunnel comes back after a reboot. Continue once the tunnel shows **Healthy**.
3. **Point a hostname at Couchcade.** Open the tunnel, then **Routes > Add route > Published application**. Hostname: a subdomain such as `play` on your domain. Service URL: `http://localhost:3000`. Save. WebSockets, which the game runs on, work through tunnels with no extra setting.
4. **Tell Couchcade its public address**, which turns rooms on:
   - Docker: in `docker-compose.yml`, uncomment `PUBLIC_URL: https://play.example.com` (with your hostname) and `HOST_PIN`, then `docker compose up -d`.
   - systemd: in `/etc/systemd/system/couchcade.service`, uncomment the `PUBLIC_URL` and `HOST_PIN` lines, then `sudo systemctl daemon-reload && sudo systemctl restart couchcade`.
5. **Try it** from a phone on mobile data: open `https://play.example.com/tv`, enter the PIN, and scan the code with another phone.

**Keep strangers out.** Anyone who finds the address could open a room, so set a **host PIN** (`HOST_PIN`). A TV asks for it once and remembers it, so tell your friends the PIN along with the link. Phones never need it: they need the room code, which only the people in front of that TV can see. On top of that, Couchcade limits each internet address to a few new rooms, wrong room codes and wrong PINs at a time, allows at most 20 rooms (`MAX_ROOMS`) of 8 players each, closes a room after 10 minutes with nobody connected (`ROOM_IDLE_MIN`), and never serves `/api/logs` through the tunnel.

**How many games at once?** The server's CPU is rarely the limit: on a 2.3 GHz server, 50 card games with 8 players each used under 1 ms of every 16 ms tick, and 40 Stickup games about 2.5 ms. Your internet **upload** speed is what runs out first. A board or card game sends the TV about 2 to 10 KB/s, so hundreds would fit. An action game streams 60 frames a second, about 100 to 250 KB/s (1 to 2 Mbit/s) for each room playing one. Action games also feel the extra trip through the internet more than turn-based games do.

To run a server for online play without a tunnel (behind Caddy or nginx on the same machine, or on a cloud host), set `PUBLIC_URL` the same way. Forwarded headers (`X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Proto`, `CF-Connecting-IP`) are only believed from a proxy on the same machine; set `TRUST_PROXY=1` if the proxy runs elsewhere, such as another container.

### Then

- **TV:** open `http://localhost:3000/tv` on the computer connected to the TV, then press **F** for full screen. The startup message shows the exact address: if port 3000 is already taken by another app, Couchcade uses the next free one (3001 to 3010).
- **Phones:** scan the QR code on the TV. If phones can't open it, the computer may have picked the wrong network address (common with VPNs, Docker or virtual machines): click **Wrong address? Switch** under the code or press **I** on the TV to cycle through this computer's other addresses. See also [Troubleshooting](#troubleshooting).
- The first time it runs, your firewall may ask whether to allow incoming connections. Allow them on **private** networks, or phones can't connect.

### Options

| Flag | Environment variable | What it does |
| --- | --- | --- |
| `--port 3100` | `PORT=3100` | Use exactly this port (and stop if it's busy). Without it: 3000, or the next free one up to 3010. |
| `--host-ip 192.168.1.50` | `HOST_IP=192.168.1.50` | The address to put in the QR code, if the one it finds is wrong. |
| `--public-url https://play.example.com` | `PUBLIC_URL=...` | The address the internet reaches this server on; TVs opened through it put it in their QR code. Turns rooms on. See [Play from anywhere](#play-from-anywhere-a-link-instead-of-an-install). |
| `--rooms` | `ROOMS=1` | Give every TV page its own room code, so several groups can play at once. `ROOMS=0` keeps one shared room even with `PUBLIC_URL`. |
| `--host-pin 2468` | `HOST_PIN=2468` | With rooms on, a TV must enter this PIN to open a room. |
| | `MAX_ROOMS=20` / `ROOM_IDLE_MIN=10` | Most rooms open at once; minutes before an empty room closes. |
| | `TRUST_PROXY=1` | Believe forwarded headers from a reverse proxy on another machine or container. |
| `--open` / `--no-open` | `OPEN_BROWSER=1` / `0` | Open the TV page in the default browser once running. The downloads do this by default; `npm run dev` and `npx` don't. |
| | `LOG_LEVEL=debug` | More detail in the log; see [Logging](CONTRIBUTING.md#logging). |
| | `LOG_FILE=off` or a path | Don't write a log file, or write it there. |
| | `DISABLE_LOG_API=1` | Turn off `/api/logs` (handy on a network shared with strangers). |
| | `TICK_HZ=30` | Halve the server's work on a very slow machine. |

Flags work with the downloads, `npx couchcade` and `npm start --`; `couchcade --help` lists them. Environment variables work everywhere, including `npm run dev` (`PORT=3100 npm run dev`).

## Playing

1. Everyone scans the code on the TV and types a name. The first person to join is the **host**.
2. The host picks a game on their phone (Board & Card or Arcade tab) and taps **Start**. Tap **+ Add bot** to fill empty seats with computer players; bots play every game.
3. Games with something to learn open with a short animated how-to-play on the TV, under a minute, with every phone showing the same step. The host can step through it or tap **Skip rules**. Mid-game, **? Rules** on any phone shows the rules again.
4. When the game ends, everyone sees the results, then it goes back to the lobby. Anyone who drops off can scan again and gets their seat back. If it's their move in a board or card game, the game pauses and the TV counts down 45 seconds for them to come back before it plays on without them (the host can play on sooner).

Sound plays on the TV: synthesized effects and a narrator. Browsers only allow sound after you interact, so press any key or click on the TV page once.

The narrator uses a natural voice (the open [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) model) that runs in the TV's browser. The first time, the TV downloads it in the background from jsDelivr and Hugging Face (about 110 MB, then it's kept), and the browser's built-in voice reads the lines until it's ready. It also falls back to the built-in voice if the download is blocked or the computer is too slow. Press **V** to switch between the two voices. The natural voice runs fastest when the TV page is on `https` (like couchcade.app) or `localhost`, where it can use several CPU cores.

### TV keyboard shortcuts

| Key | What it does |
| --- | --- |
| **F** | Full screen |
| **Arrow keys** / **Tab** | Pick a game / switch between Board & Card and Arcade (in the lobby) |
| **B** / **Shift+B** | Add / remove a bot |
| **Enter** | Start |
| **M** / **N** | Mute / narrator on or off (remembered per browser) |
| **V** | Natural narrator voice or the browser's built-in voice (remembered per browser) |
| **S**, **Esc** or **Enter**; **←/→** | Skip the how-to-play; step through it |
| **R** | Replay the how-to-play mid-game |
| **S** | Play on without a player whose phone dropped (while the TV waits for them) |
| **J** | Show a join QR code during a game |
| **I** | Switch the join address (when the computer has more than one) |
| **L** | Latency overlay |
| **Esc** twice | End the game (once skips the results) |

## Troubleshooting

- **Phones can't open the page.**
  - They must be on the same network as the computer. **Guest, office, school and hotel Wi-Fi** usually has "client isolation", which stops devices on it from reaching each other; Couchcade can't work around that. Use a home network, or turn on your phone's hotspot and connect the computer and the other phones to it.
  - **Firewall.** Windows Defender Firewall asks the first time: allow Couchcade on **private** networks. If you clicked Cancel, go to Windows Security > Firewall & network protection > Allow an app through firewall, and tick **Private** for Couchcade (or Node.js). Windows also blocks it if your Wi-Fi is set to Public: Settings > Network & internet > Wi-Fi > your network > **Private network**. On macOS, check System Settings > Network > Firewall > Options and allow Couchcade (or `node`). On Linux with ufw: `sudo ufw allow 3000/tcp`.
  - A **VPN** on the computer can grab the network; try with it off.
- **Wrong address in the QR code.** Press **I** on the TV (or click **Wrong address? Switch**) to try this computer's other addresses. To fix it for good, start with `--host-ip 192.168.1.50` (or `HOST_IP=...`) using the address of the computer's Wi-Fi or Ethernet connection. Under WSL or in Docker the detected address is the virtual one: set `HOST_IP` to the Windows/host machine's address.
- **"Port 3000 is already in use".** Without `--port`, Couchcade moves to 3001-3010 by itself. With `--port`/`PORT` it uses exactly that port, so pick another or close the other copy of Couchcade.
- **Lag in an action game.** Switch the TV to its **Game mode** picture setting; most of the delay is usually the TV's own picture processing and the Wi-Fi. Press **L** on the TV to see each phone's round trip and Wi-Fi stalls.
- **Something went wrong during a game.** The log has the details. Its path is in the startup message: from source `logs/couchcade.log`; the downloads and `npx` use `~/Library/Logs/Couchcade/` on macOS, `%LOCALAPPDATA%\Couchcade\logs\` on Windows and `~/.local/state/couchcade/` on Linux; Docker logs to `docker logs`. The last 300 lines are also at `http://<address>:3000/api/logs` from any device on the Wi-Fi. When reporting a problem, include the `WARN` and `ERROR` lines from around that time.

### Unsigned downloads

The downloads aren't signed or notarized yet, so the OS warns about them the first time:

- **macOS:** "Apple could not verify Couchcade..." Click **Done**, then open System Settings > **Privacy & Security**, scroll to Security, and click **Open Anyway** next to the message about Couchcade. Confirm, and it opens normally from then on.
- **Windows:** SmartScreen says "Windows protected your PC". Click **More info**, then **Run anyway**.
- **Linux:** browsers drop the executable bit on downloads, so run `chmod +x couchcade-linux-*` first.

## Contributing

Want to add a game or fix something? [CONTRIBUTING.md](CONTRIBUTING.md) covers how the code fits together, running it locally, adding a game, tests and releases.

## License

MIT. See [LICENSE](LICENSE).

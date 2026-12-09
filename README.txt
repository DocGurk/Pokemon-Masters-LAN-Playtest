Pokémon Masters playtest

Extract the ZIP. Run from the extracted folder with Python 3.10+.

Password-protected internet playtest

1. Point a DNS name such as playtest.example.com at the host's public
   address. If behind a router, forward TCP 80 and 443 to the Caddy host.
   Keep port 8000 local.
2. Install Caddy 2.8+ and run caddy hash-password. Enter a unique password
   at its prompt. In Caddyfile, replace playtest.example.com with your DNS
   name and REPLACE_WITH_PASSWORD_HASH with the output. The example
   username is playtester.
3. In one terminal run:

       py playtest_server.py --players 2

4. In a separate terminal run:

       caddy validate --config Caddyfile --adapter caddyfile
       caddy run --config Caddyfile --adapter caddyfile

5. Everyone opens https://your-dns-name/, signs in with the username and
   password, then enters the room code printed by Python. The HTTPS
   password covers the page, assets, and room API.

Direct LAN playtest

For a private LAN session without the Caddy proxy, run:

    py playtest_server.py --bind 0.0.0.0 --players 2

Other players open http://<host LAN IP>:8000/. The --players option accepts
1 through 4. Use 1 for a solo room. Multiplayer rooms also let the first
trainer start immediately while other seats are open.
Use python or python3 if your system uses that command.

Linux launcher

From the deployed game directory, start the room with:

    sh ./start-playtest.sh --players 2

The default address is 127.0.0.1:8000, which matches the Caddy proxy.
For solo play, start a room with sh ./start-playtest.sh --players 1.
To keep the room running after signing out of SSH:

    nohup sh ./start-playtest.sh --players 2 > playtest.log 2>&1 &
    tail -f playtest.log

Stop the game server from a Linux SSH session with:

    sh ./stop-playtest.sh

Shutting down the game server clears the current room and its progress.

Map and session behavior

This bundle uses the latest supplied 68-location map. Copy
viridian_forest.jpg into assets/maps/ for the forest background.
Without that image, forest routes and tiles still appear on a grid.
To update the map, replace map-layout.json before starting a room.

The LAN game reads the compiled Pokémon and trainer catalogs from
assets/chips/chips.json and assets/trainers/trainers.json at startup.
The Team tab reads assets/moves/moves.json for move reference data.
Chip and trainer compilation refresh it. To regenerate it on its own:

    py download_pokemon_art.py --compile "Pokemon & Move Database.xlsx" --moves-only

The Team tab displays the expected attack roll and roll range against
a neutral target, including the Pokémon's level and any current Burn.
Combat tooltips use the current target's type matchup. The Guide's Icon
key explains the die, Power, Level, type modifier, EV, and roll range
symbols. Hover or focus a symbol for its explanation. In the map editor,
hover a map marker or tool icon to see its meaning.

The map's existing team values 0 and 1 select Bugcatcher and Falkner.
A custom map can also use a team string in the form
sheet / category / trainer, using the fields from the trainer catalog.

Each trainer chooses their rival at the first colored rival encounter.
A Rival Battle node uses its color to choose that rival's compiled lineup.
Connect it to a town or camp with an unrestricted two-way road to put
the challenge in the town menu. You can also set an assigned rival tier
directly in the map editor's Towns tab.

The map editor also supports color-based Rocket Grunt and Special Trainer
nodes, fixed VIP lineups, and Special Event nodes with custom instructions.
A Stop Movement node ends the current roll when reached.

Regenerate trainer cards from the workbooks with:

    py download_pokemon_art.py --compile "Pokemon & Move Database.xlsx" --trainers "Special Trainer.xlsx"

Use menu option 6 for Gym Leaders or option 7 for Rivals. From the command
line, add --trainer-sheet "Gym Leaders" or --trainer-sheet "Rivals".
Both options update that worksheet and retain the other cards in the catalog.

The compiler groups the PNGs and catalog by Normal, VIP, Gym, Rival, and Evil Team.
Gym cards use the roster's Gym # for their rank. Rival cards use the
roster's color tier and the order in Team Progression. Evil Team cards
use the evil-team status and folder. Elite Four and Champion cards use VIP status.

Pick Create room in the lobby to open a solo room or a room with 2–4 seats.
Share the displayed room code with players joining that room. The host can
also use the room code printed at startup. A server accepts up to 16
player-created rooms, and those rooms expire after two hours of inactivity.
Trainer 1 can use Download room save to export every trainer's last
synced progress as a JSON file. Use Load room save from the lobby to
open it later with a fresh room code. Other players should rejoin in
their original trainer order to reclaim their saved teams. Keep the
JSON file locally to resume after expiry or a server restart.

Each browser controls its own trainer and rolls locally. Other players'
map positions and battle indicators sync. Trainers take independent
turns against existing encounters. The password controls who can join
the playtest. Players with access run their own game logic in their
browser. Refresh the same tab to reclaim your trainer. Stopping the
Python host clears the room and progress.

Game source files

Pokemon-Masters-LAN.html contains the page and the inline layout block
used by the map editor's HTML export. The game code lives in assets/game/.

  state.js and session.js    Trainer state, room startup, and LAN sync
  catalog.js and artwork.js Compiled data, card rendering, and fallback art
  map.js and battle.js      Map movement, encounters, and combat rules
  team.js and views.js      Team, inventory, facilities, and screen controls
  game.css                  Game styles

Compile assets on Windows

Run setup-compiler.bat once. It uses Python 3.10 or newer if available,
or installs Python 3.13 with WinGet. It installs Pillow and openpyxl
into the project's .venv so setup and compilation use the same Python.

Run compile-assets.bat to build Pokémon chips, trainer cards, and the
move table. The first run fetches any missing PokéAPI catalog CSVs.
Run compile-assets.bat menu to pick individual jobs or download portraits.

On a computer with GIMP 3 and 000_NewTemplate.xcf in gimp/, run:

    compile-assets.bat gimp

Pass a folder after gimp to use a different template location or the full
GIMP Files archive. This exports type and ability icons, stars, and colored
borders before compiling. It also exports the Trap symbol when the full
archive is supplied or available as a sibling of the project. Later runs
reuse assets/gimp-assets/. Changes in the workbooks still set the card
stats and moves. Custom PNG overrides in assets/chip-icons/ take priority.

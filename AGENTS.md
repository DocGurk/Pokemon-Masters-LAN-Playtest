# Project UI guidance

- Treat color coding as part of the game’s rules and feedback. Keep colors that convey the same meaning consistent across the map, editor, cards, and combat. When adding a temporary highlight, preserve colors that already carry information. For example, reachable nodes get a green outline while their fills continue to show node type or encounter pool.
- Make iconography a primary design goal. Reuse the same symbol for the same concept in the game, map editor, cards, Guide, and tooltips. Use icons for recognizable types, effects, and states, with accessible names and hover or focus explanations. Keep visible text for values, actions, and distinctions the icon cannot convey. Maintain the Guide’s icon key when symbols change.
- Choose player-facing wording deliberately. Use the same term for the same mechanic across action labels, tooltips, the Guide, and the log. Describe what actually happens, including what a number measures and when an effect applies.
- Teach rules in dependency order. Introduce the category and its core rule before individual cases. Explain the single Status slot before describing Burn, Poison, or other statuses.
- Update `assets/game/guide.html` when player-facing mechanics or terminology change. The in-game Guide and keyword tooltips both use that file.
- Keep player preference controls and wording in `assets/game/options.html` as options evolve.
- When a change could spoil information, reduce a challenge, or otherwise take away an experience some players enjoy, add an option to turn it off in the same change. Preserve the prior experience when the option is off. Save personal display and assist preferences per browser. Use a room-wide setting for mechanics that need to stay consistent across players.
- When deploying changed game scripts or styles, update their shared `v` query value in `Pokemon-Masters-LAN.html` so clients load a matching set of files.
- When a change requires restarting the server, call it out in the final response as **🔴 SERVER RESTART REQUIRED**. Render the bold text in red when the interface supports text color. Use the red marker and bold text in plain Markdown.

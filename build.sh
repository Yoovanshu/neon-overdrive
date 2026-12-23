#!/bin/bash
# Rebuilds index.html from the files in src/ (run from this folder)
cd "$(dirname "$0")"
{ cat src/p1_head.html
  cat src/p2_core.js src/p3_city.js src/p4_fx_audio.js src/p4c_sound.js src/p4d_tod.js src/p4b_touch.js src/p5_vehicle.js src/p6_player.js \
      src/p7_ai_police.js src/p8_missions.js src/p8b_story.js src/p9a_gl3d.js src/p9b_models.js src/p9b2_models2.js \
      src/p9c_city3d.js src/p9c2_life.js src/p9c3_breakables.js src/p9d_render3d.js src/p9e_systems.js src/p9f_street.js src/p9g_actors.js src/p9h_cheats.js src/p10_game.js
  printf '</script>\n</body>\n</html>\n'
} > index.html
echo "built index.html"

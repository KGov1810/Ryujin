# Model sources and licences

All models except Kodama, the dragons listed as sculpted in Blender and the five bosses were generated with Meshy (meshy.ai) on 2026-12-22 and 2026-12-23, and converted with `scripts/models.ts`.

| Model | Meshy download |
|---|---|
| Okibi | `Meshy_AI_Solarflare_Dragon_20261222_texture.glb` |
| Shizuku | `Meshy_AI_Moonlit_Celestial_Dragon_20261222_texture.glb`, reworked in Blender (see below) |
| Hibana | `Meshy_AI_Celestial_Prism_Dragon_20261222_texture.glb` |
| Ishigaki | `Meshy_AI_StoneDragonBeast3D_20261223_image-to-3d-texture.glb` |
| Wakaba | `Meshy_AI_young_leaf_dragon_3d_20261223_image-to-3d-texture.glb` |
| Hayate | `Meshy_AI_Volumetric_Wind_Dragon_20261223_image-to-3d-texture.glb` |
| Tsurara | `Meshy_AI_Ice_Dragon_20261223_image-to-3d-texture.glb` |
| Dokunuma | `Meshy_AI_swamp_poison_dragon_model_20261223_image-to-3d-texture.glb` |
| Kurogane | `Meshy_AI_winged_armored_dragon_20261223_image-to-3d-texture.glb` |
| Tsukikage | `Meshy_AI_Moon_Dragon_20261223_image-to-3d-texture.glb` |
| Sango | `Meshy_AI_coral_reef_dragon_3d_20261223_image-to-3d-texture.glb` |
| Kazan | `Meshy_AI_volcano_dragon_model_20261223_image-to-3d-texture.glb` |
| Inazuma | `Meshy_AI_Fierce_Celestial_Dragon_3D_20261223_image-to-3d-texture.glb` |
| Shikkoku | `Meshy_AI_shadow_dragon_model_20261223_image-to-3d-texture.glb` |
| Suigin | `Meshy_AI_Three_Headed_Silver_Hydra_20261223_image-to-3d-texture.glb` |
| Kodama | none: sculpted by code for this project |
| Tatsuko | none: sculpted in Blender by code for this project |
| Tsubame | none: sculpted in Blender by code for this project |
| Sabi | none: sculpted in Blender by code for this project |
| Hotaru | none: sculpted in Blender by code for this project |
| Kitsunebi | none: sculpted in Blender by code for this project |
| Ibuki | none: sculpted in Blender by code for this project |
| Kagami | none: sculpted in Blender by code for this project |
| Enishi | none: sculpted in Blender by code for this project |
| Kinoko | none: sculpted in Blender by code for this project |
| Kiba | none: sculpted in Blender by code for this project |
| Mamori | none: sculpted in Blender by code for this project |
| Suzaku | none: sculpted in Blender by code for this project |
| Iai | none: sculpted in Blender by code for this project |
| Taiko | none: sculpted in Blender by code for this project |
| Mogura | none: sculpted in Blender by code for this project |
| Kumo | none: sculpted in Blender by code for this project |
| Renge | none: sculpted in Blender by code for this project |
| Goshiki | none: sculpted in Blender by code for this project |
| Kogane | none: sculpted in Blender by code for this project |
| Toki | none: sculpted in Blender by code for this project |
| Ryūsei | `Meshy_AI_comet_dragon_3d_20261223_image-to-3d-texture.glb` |
| Gaikotsu | `Meshy_AI_Chunky_Bone_Dragon_20261223_image-to-3d-texture.glb` |
| Nichirin | `Meshy_AI_Golden_Sun_Dragon_3D_20261223_image-to-3d-texture.glb` |
| Kurayami | `Meshy_AI_VoidDragon_20261223_image-to-3d-texture.glb` |
| Soldier (`soldier`) | `Meshy_AI_Red_Armor_Spearman_20261222_image-to-3d-texture.glb` |
| Runner (`runner`) | `Meshy_AI_Orange_Hood_Rogue_20261222_image-to-3d-texture.glb` |
| Hound (`swarm`) | `Meshy_AI_Black_Wolf_Warrior_20261222_image-to-3d-texture.glb` |
| Shield bearer (`bearer`) | `Meshy_AI_Samurai_Warrior_with_Shield_20261222_image-to-3d-texture.glb` |
| Healer (`healer`) | `Meshy_AI_Green_Robe_Mage_20261222_image-to-3d-texture.glb` |
| Colossus (`colossus`) | `Meshy_AI_Armored_Ogre_Warrior_20261222_image-to-3d-texture.glb` |

Shizuku's Meshy model was reworked in Blender, on a script written for this project, into a coiled body without legs, then converted with the same script. The Blender scripts of Shizuku and Kodama are not in this repository.

Kodama was sculpted by code for this project, without Meshy and without any third-party source, then converted with the same script.

The dragons sculpted in Blender come from `scripts/dragons/`, without Meshy and without any third-party source. One script rebuilds one dragon, then the same script converts it:

    blender -b --factory-startup -P scripts/dragons/make.py -- tatsuko <folder>
    npm run models -- <folder>/tatsuko.glb tatsuko

The five bosses (`huntsman`, `apothecary`, `harpooner`, `smith`, `commodore`) were sculpted and painted by code for this project, without Meshy and without any third-party source. `scripts/bosses.py` rebuilds them in Blender, with `scripts/thunder.py` for the ship of `commodore`:

    blender -b --factory-startup -P scripts/bosses.py

Add `-- smith` to rebuild only one. The shapes in `packages/client/src/scene/` are still drawn while a model is on its way.

The flying hunter (`glider`) has no download: it is built in `packages/client/src/scene/glider.ts`.

Licence of Kodama, of the dragons sculpted in Blender and of the five bosses: original work of this project. No credit required.

Licence of the others: made on a paid Meshy plan, as stated by the project member who generated them. Meshy's pricing page says paid users own the assets they create. No credit required.

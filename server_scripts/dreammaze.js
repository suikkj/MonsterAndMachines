// ============================================================================
//  DreamMaze v2  —  labirinto PROCEDURAL e infinito, 10 andares
//
//  Geometria (baseada no Labirinto2.schematic): parede de 1 bloco, corredor de 11
//  (passo 12). Cada tile de 384x384 (24x24 chunks) x cada andar tem labirinto
//  proprio, gerado por PRNG deterministica de 32 bits — nada de padrao fixo.
//
//  Salas: Museu (andar 2) e Biblioteca (andar 3), 24x24x20, 3% por 64 chunks.
//
//  Escadas: 4 pocos por (tile, andar) em caracol de lajes (degrau de 0,5),
//  ligando o andar f ao f+1. Como os pocos mudam de celula a cada andar, subir
//  duas vezes leva a lugares sem relacao -> o jogador nao memoriza o mapa.
//
//  Nao usar const/let (o reload reavalia o script no mesmo contexto Rhino).
// ============================================================================
(function () {

  // --------------------------------------------------------------- config ---
  var DIM_ID = 'dreammaze:dreammaze'
  var FLOORS = 10             // andares
  var PLATE = 2               // espessura da laje (stone_bricks + moss_block)
  var WALLH = 20              // altura da parede acima do piso (medido no .schem)
  var FPITCH = PLATE + WALLH  // 22 = passo vertical de um andar
  var HEIGHT = 224            // altura total da dimensao

  var CELLP = 12              // passo da celula: 1 parede + 11 corredor (salas largas)
  var CELLS = 32              // celulas por eixo do tile
  var TILE = CELLP * CELLS    // 384 (multiplo de 16 -> emenda perfeita)
  var TILE_CHUNKS = TILE / 16 // 24

  // Passe livre = nivel de permissao 2 (OP de servidor, o mesmo que /gamemode,
  // /tp, /give). Nao e lista fixa de nick: quem for opado ganha na hora, quem for
  // desopado perde na hora. Quem nao e OP continua sem voar e sem quebrar a
  // estrutura do labirinto.
  var OP_LEVEL = 2

  var SEED = 1337             // muda aqui para um labirinto totalmente diferente
  var STAIRS_PER_TILE = 4     // pocos de escada por andar (era 6: menos escada = mais dificil)

  // ---- SALAS (Museu e Biblioteca, 24x24x20 = 2x2 celulas x 1 andar) --------
  var ROOM_REGION = 128       // 8x8 chunks = "a cada 64 chunks"
  var ROOM_CHANCE = 20        // % por regiao e por andar (era 3)
  var ROOMS_DEF = [
 {
  "id": "biblioteca",
  "w": 24,
  "h": 20,
  "l": 24,
  "floor": 1,
  "palette": [
   "minecraft:bookshelf",
   "minecraft:oak_planks",
   "minecraft:air",
   "irons_spellbooks:inscription_table[facing=east,type=right,waterlogged=false]",
   "irons_spellbooks:inscription_table[facing=east,type=left,waterlogged=false]",
   "minecraft:ladder[facing=north,waterlogged=false]",
   "enchantinginfuser:advanced_enchanting_infuser",
   "refurbished_furniture:gray_sofa[facing=north,shape=left]",
   "refurbished_furniture:gray_sofa[facing=east,shape=corner_left]",
   "minecraft:chest[facing=east,type=single,waterlogged=false]",
   "decocraft:cottage_coffee_table[facing=west]",
   "refurbished_furniture:gray_sofa[facing=east,shape=middle]",
   "ars_nouveau:alteration_table[facing=east,part=foot]",
   "ars_nouveau:alteration_table[facing=east,part=head]",
   "minecraft:chest[facing=south,type=single,waterlogged=false]",
   "ars_nouveau:alteration_table[facing=north,part=head]",
   "ars_nouveau:alteration_table[facing=south,part=foot]",
   "ars_nouveau:alteration_table[facing=north,part=foot]",
   "pastel:polished_basalt_slab[type=bottom,waterlogged=false]",
   "ars_nouveau:alteration_table[facing=south,part=head]",
   "pastel:polished_basalt",
   "ars_nouveau:alteration_table[facing=west,part=head]",
   "ars_nouveau:alteration_table[facing=west,part=foot]",
   "minecraft:chest[facing=north,type=single,waterlogged=false]",
   "disenchanting_table:disenchanting_table[facing=south]",
   "ars_nouveau:alteration_table[facing=east,part=other]",
   "disenchanting_table:disenchanting_table[facing=west]",
   "disenchanting_table:disenchanting_table[facing=east]",
   "ars_nouveau:alteration_table[facing=south,part=other]",
   "ars_nouveau:alteration_table[facing=north,part=other]",
   "pastel:liquid_crystal[level=0]",
   "disenchanting_table:disenchanting_table[facing=north]",
   "ars_nouveau:alteration_table[facing=west,part=other]",
   "minecraft:soul_lantern[hanging=false,waterlogged=false]",
   "pastel:polished_basalt_pillar[axis=y]",
   "firesenderexpansion:infused_anchor",
   "pastel:onyx_basalt_light[axis=y]",
   "pastel:polished_onyx_block",
   "pastel:item_bowl_basalt",
   "pastel:enchanter",
   "minecraft:soul_lantern[hanging=true,waterlogged=false]",
   "minecraft:chain[axis=y,waterlogged=false]"
  ],
  "rle": "25:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,35:0,2:2,13:0,8:2,1:0,2:2,2:0,9:2,2:0,1:3,3:2,2:0,1:2,2:0,2:2,2:0,1:2,7:0,1:2,2:0,1:4,1:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,7:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,1:2,2:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,5:2,2:0,1:2,2:0,4:2,2:0,1:2,1:0,8:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,5:0,2:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,1:0,6:2,1:0,10:2,3:0,3:2,1:0,1:2,1:0,1:2,1:0,2:2,5:0,1:2,1:0,1:2,6:0,1:2,3:0,1:2,1:0,1:2,1:0,6:2,1:0,1:2,1:0,3:2,4:0,1:5,1:0,3:2,1:0,1:2,1:0,2:2,5:0,1:2,3:0,1:2,6:0,1:2,2:0,2:2,1:0,2:2,5:0,1:2,3:0,1:2,4:0,3:2,3:0,1:2,1:0,2:2,2:0,8:2,4:0,1:2,5:0,7:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,1:2,1:0,1:2,1:6,1:2,4:0,1:2,2:0,10:2,2:0,1:2,1:0,3:2,4:0,1:2,2:0,1:2,8:0,2:2,1:0,5:2,4:0,13:2,2:0,1:2,9:0,1:2,6:0,1:2,3:0,1:2,2:0,1:2,9:0,2:2,1:0,2:2,1:7,1:8,4:0,1:2,2:0,1:2,7:0,1:9,6:2,1:10,1:11,4:0,1:2,2:0,5:2,5:0,2:2,1:0,2:2,1:10,1:11,1:0,7:2,3:0,1:5,18:0,1:2,17:0,2:2,13:0,8:2,1:0,2:2,2:0,9:2,2:0,4:2,2:0,1:2,2:0,2:2,2:0,1:2,7:0,1:2,2:0,2:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,7:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,1:2,2:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,5:2,2:0,1:2,2:0,4:2,2:0,1:2,1:0,8:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,5:0,2:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,1:0,6:2,1:0,10:2,3:0,3:2,1:0,1:2,1:0,1:2,1:0,2:2,5:0,1:2,1:0,1:2,6:0,1:2,3:0,1:2,1:0,1:2,1:0,6:2,1:0,1:2,1:0,3:2,4:0,1:5,1:0,3:2,1:0,1:2,1:0,2:2,5:0,1:2,3:0,1:2,6:0,1:2,2:0,2:2,1:0,2:2,5:0,1:2,3:0,1:2,4:0,3:2,3:0,1:2,1:0,2:2,2:0,8:2,4:0,1:2,5:0,7:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,1:2,1:0,3:2,4:0,1:2,2:0,10:2,2:0,1:2,1:0,3:2,4:0,1:2,2:0,1:2,8:0,2:2,1:0,5:2,4:0,13:2,2:0,1:2,9:0,1:2,6:0,1:2,3:0,1:2,2:0,1:2,9:0,2:2,1:0,4:2,4:0,1:2,2:0,1:2,7:0,9:2,4:0,1:2,2:0,5:2,5:0,2:2,1:0,4:2,1:0,7:2,3:0,1:5,18:0,1:2,17:0,2:2,13:0,8:2,1:0,2:2,2:0,9:2,2:0,4:2,2:0,1:2,2:0,2:2,2:0,1:2,7:0,1:2,2:0,2:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,7:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,1:2,2:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,5:2,2:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,8:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,5:0,2:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,1:0,6:2,1:0,10:2,3:0,3:2,1:0,1:2,1:0,1:2,1:0,2:2,5:0,1:2,1:0,1:2,10:0,1:2,1:0,1:2,1:0,2:2,1:0,3:2,1:0,1:2,1:0,3:2,4:0,1:5,1:0,3:2,1:0,1:2,1:0,2:2,5:0,1:2,3:0,1:2,6:0,1:2,3:0,1:2,1:0,2:2,5:0,1:2,3:0,1:2,4:0,3:2,3:0,1:2,5:0,8:2,4:0,1:2,5:0,7:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,1:2,1:0,3:2,4:0,1:2,2:0,10:2,2:0,1:2,1:0,3:2,4:0,1:2,2:0,1:2,8:0,1:2,2:0,5:2,4:0,13:2,2:0,1:2,9:0,1:2,10:0,1:2,2:0,1:2,9:0,2:2,1:0,4:2,4:0,1:2,2:0,1:2,9:0,7:2,4:0,1:2,2:0,1:2,1:0,3:2,5:0,2:2,1:0,4:2,1:0,7:2,3:0,1:5,51:0,8:2,1:0,2:2,2:0,9:2,2:0,4:2,2:0,1:2,2:0,2:2,2:0,1:2,7:0,1:2,2:0,2:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,7:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,1:2,2:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,5:2,2:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,8:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,5:0,2:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,1:0,6:2,1:0,10:2,3:0,3:2,1:0,1:2,1:0,1:2,1:0,2:2,5:0,1:2,1:0,1:2,10:0,1:2,1:0,1:2,1:0,2:2,1:0,3:2,1:0,1:2,1:0,3:2,4:0,1:5,1:0,3:2,1:0,1:2,1:0,2:2,5:0,1:2,3:0,1:2,6:0,1:2,3:0,1:2,1:0,2:2,5:0,1:2,3:0,1:2,4:0,3:2,3:0,1:2,5:0,8:2,4:0,1:2,5:0,7:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,10:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,13:2,2:0,1:2,9:0,1:2,10:0,1:2,2:0,1:2,9:0,2:2,1:0,4:2,4:0,1:2,2:0,1:2,9:0,7:2,4:0,1:2,2:0,1:2,1:0,3:2,5:0,2:2,1:0,4:2,1:0,7:2,3:0,1:5,51:0,8:2,1:0,2:2,2:0,9:2,2:0,4:2,2:0,1:2,2:0,2:2,2:0,1:2,7:0,1:2,2:0,2:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,7:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,1:2,2:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,5:2,2:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,8:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,5:0,2:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,1:0,6:2,1:0,10:2,3:0,3:2,1:0,1:2,1:0,1:2,1:0,2:2,5:0,1:2,1:0,1:2,10:0,1:2,1:0,1:2,1:0,2:2,1:0,3:2,1:0,1:2,1:0,3:2,4:0,1:5,1:0,3:2,1:0,1:2,1:0,2:2,5:0,1:2,3:0,1:2,6:0,1:2,3:0,1:2,1:0,2:2,5:0,1:2,3:0,1:2,4:0,3:2,3:0,1:2,5:0,8:2,4:0,1:2,5:0,7:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,10:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,13:2,2:0,1:2,9:0,1:2,10:0,1:2,2:0,1:2,9:0,2:2,1:0,4:2,4:0,1:2,2:0,1:2,9:0,7:2,4:0,1:2,2:0,1:2,1:0,3:2,5:0,2:2,1:0,4:2,1:0,7:2,3:0,1:5,51:0,8:2,1:0,2:2,2:0,9:2,2:0,4:2,2:0,1:2,2:0,2:2,2:0,1:2,7:0,1:2,2:0,2:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,7:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,2:2,2:0,1:2,2:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,2:0,1:2,2:0,5:2,2:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,8:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,5:0,2:2,5:0,1:2,2:0,1:2,1:0,1:2,3:0,1:2,1:0,1:2,1:0,6:2,1:0,10:2,3:0,3:2,1:0,1:2,1:0,1:2,1:0,2:2,5:0,1:2,1:0,1:2,10:0,1:2,1:0,1:2,1:0,2:2,1:0,3:2,1:0,1:2,1:0,3:2,4:0,1:5,1:0,3:2,1:0,1:2,1:0,2:2,5:0,1:2,3:0,1:2,6:0,1:2,3:0,1:2,1:0,2:2,5:0,1:2,3:0,1:2,4:0,3:2,3:0,1:2,5:0,8:2,4:0,1:2,5:0,7:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,10:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,1:2,2:0,1:2,8:0,13:2,2:0,1:2,9:0,1:2,10:0,1:2,2:0,1:2,9:0,2:2,1:0,4:2,4:0,1:2,2:0,1:2,9:0,7:2,4:0,1:2,2:0,1:2,1:0,3:2,5:0,2:2,1:0,4:2,1:0,7:2,3:0,1:5,51:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,14:1,1:0,7:1,2:0,1:1,1:0,11:1,1:0,8:1,3:0,1:5,1:0,11:1,1:0,7:1,2:0,1:1,1:0,20:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,20:1,1:5,54:0,1:12,1:13,5:2,1:14,6:2,1:12,1:13,7:0,18:2,5:0,20:2,3:0,1:15,20:2,1:16,2:0,1:17,5:2,9:18,6:2,1:19,2:0,5:2,1:18,9:20,1:18,6:2,2:0,4:2,1:18,11:20,1:18,5:2,2:0,3:2,1:18,5:20,3:2,5:20,1:18,4:2,2:0,3:2,1:18,5:20,3:2,5:20,1:18,4:2,2:0,3:2,1:18,5:20,3:2,5:20,1:18,4:2,2:0,3:2,1:18,2:20,9:2,2:20,1:18,4:2,2:0,3:2,1:18,2:20,9:2,2:20,1:18,4:2,2:0,3:2,1:18,2:20,9:2,2:20,1:18,4:2,2:0,3:2,1:18,5:20,3:2,5:20,1:18,4:2,2:0,3:2,1:18,5:20,3:2,5:20,1:18,4:2,2:0,3:2,1:18,5:20,3:2,5:20,1:18,4:2,2:0,4:2,1:18,11:20,1:18,5:2,2:0,1:15,4:2,1:18,9:20,1:18,5:2,1:16,2:0,1:17,5:2,9:18,6:2,1:19,3:0,20:2,5:0,18:2,7:0,1:21,1:22,6:2,1:23,5:2,1:21,1:22,1:0,1:5,53:0,1:24,1:25,13:2,1:25,1:2,1:26,5:0,1:24,18:2,1:26,3:0,1:27,20:2,1:26,2:0,21:2,1:28,2:0,1:29,21:2,2:0,22:2,2:0,6:2,9:20,7:2,2:0,5:2,1:20,3:30,3:20,3:30,1:20,6:2,2:0,5:2,1:20,1:30,1:20,1:30,3:20,1:30,1:20,1:30,1:20,6:2,2:0,5:2,1:20,3:30,3:20,3:30,1:20,6:2,2:0,5:2,11:20,6:2,2:0,5:2,11:20,6:2,2:0,5:2,11:20,6:2,2:0,5:2,1:20,3:30,3:20,3:30,1:20,6:2,2:0,5:2,1:20,1:30,1:20,1:30,3:20,1:30,1:20,1:30,1:20,6:2,2:0,5:2,1:20,3:30,3:20,3:30,1:20,6:2,2:0,6:2,9:20,7:2,2:0,21:2,1:28,2:0,1:29,21:2,2:0,1:27,20:2,1:26,3:0,1:27,18:2,1:31,5:0,1:27,1:2,1:32,13:2,1:32,1:31,1:5,52:0,1:33,18:2,1:33,3:0,1:33,20:2,1:33,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,7:2,1:34,5:2,1:34,8:2,2:0,9:2,3:18,10:2,2:0,5:2,1:34,1:2,1:34,1:2,3:20,1:2,1:34,1:2,1:34,6:2,2:0,9:2,3:20,10:2,2:0,6:2,1:18,7:20,1:18,7:2,2:0,6:2,1:18,7:20,1:18,7:2,2:0,6:2,1:18,7:20,1:18,7:2,2:0,9:2,3:20,10:2,2:0,5:2,1:34,1:2,1:34,1:2,3:20,1:2,1:34,1:2,1:34,6:2,2:0,9:2,3:18,10:2,2:0,7:2,1:34,5:2,1:34,8:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,1:33,20:2,1:33,3:0,1:33,19:2,51:0,1:35,20:2,1:35,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,7:2,1:36,5:2,1:36,8:2,2:0,22:2,2:0,5:2,1:36,1:2,1:37,5:2,1:37,1:2,1:36,6:2,2:0,9:2,3:18,10:2,2:0,8:2,1:18,3:20,1:18,9:2,2:0,8:2,1:18,3:20,1:18,9:2,2:0,8:2,1:18,3:20,1:18,9:2,2:0,9:2,3:18,10:2,2:0,5:2,1:36,1:2,1:37,5:2,1:37,1:2,1:36,6:2,2:0,22:2,2:0,7:2,1:36,5:2,1:36,8:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,1:35,20:2,1:35,50:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,7:2,1:38,5:2,1:38,8:2,2:0,22:2,2:0,5:2,1:38,9:2,1:38,6:2,2:0,22:2,2:0,22:2,2:0,10:2,1:39,11:2,2:0,22:2,2:0,22:2,2:0,5:2,1:38,9:2,1:38,6:2,2:0,22:2,2:0,7:2,1:38,5:2,1:38,8:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,50:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,15:2,1:40,6:2,2:0,22:2,2:0,11:2,1:40,10:2,2:0,22:2,2:0,22:2,2:0,22:2,50:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,13:2,1:40,8:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,15:2,1:41,6:2,2:0,22:2,2:0,2:2,1:40,8:2,1:41,10:2,2:0,22:2,2:0,22:2,2:0,22:2,50:0,22:2,2:0,22:2,2:0,22:2,2:0,2:2,1:40,19:2,2:0,13:2,1:40,8:2,2:0,22:2,2:0,16:2,1:40,5:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,13:2,1:41,8:2,2:0,22:2,2:0,22:2,2:0,22:2,2:0,15:2,1:41,6:2,2:0,22:2,2:0,2:2,1:41,8:2,1:41,10:2,2:0,22:2,2:0,22:2,2:0,22:2,50:0,22:2,2:0,22:2,2:0,22:2,2:0,2:2,1:41,19:2,2:0,13:2,1:41,4:2,1:40,3:2,2:0,22:2,2:0,9:2,1:40,6:2,1:41,5:2,2:0,20:2,1:40,1:2,2:0,7:2,1:40,7:2,1:40,6:2,2:0,11:2,1:40,10:2,2:0,22:2,2:0,16:2,1:40,5:2,2:0,5:2,1:40,7:2,1:41,8:2,2:0,22:2,2:0,2:2,1:40,19:2,2:0,8:2,1:40,13:2,2:0,15:2,1:41,6:2,2:0,18:2,1:40,3:2,2:0,2:2,1:41,8:2,1:41,10:2,2:0,22:2,2:0,16:2,1:40,5:2,2:0,22:2,50:0,22:2,2:0,22:2,2:0,22:2,2:0,2:2,1:41,19:2,2:0,3:2,1:40,9:2,1:41,4:2,1:41,3:2,2:0,22:2,2:0,5:2,1:40,3:2,1:41,6:2,1:41,5:2,2:0,20:2,1:41,1:2,2:0,7:2,1:41,7:2,1:41,6:2,2:0,11:2,1:41,10:2,2:0,22:2,2:0,16:2,1:41,5:2,2:0,5:2,1:41,3:2,1:40,3:2,1:41,8:2,2:0,22:2,2:0,2:2,1:41,19:2,2:0,8:2,1:41,13:2,2:0,15:2,1:41,6:2,2:0,18:2,1:41,3:2,2:0,2:2,1:41,8:2,1:41,10:2,2:0,22:2,2:0,16:2,1:41,5:2,2:0,22:2,50:0,22:2,2:0,22:2,2:0,22:2,2:0,2:2,1:41,19:2,2:0,3:2,1:41,9:2,1:41,4:2,1:41,3:2,2:0,22:2,2:0,5:2,1:41,3:2,1:41,6:2,1:41,5:2,2:0,20:2,1:41,1:2,2:0,7:2,1:41,7:2,1:41,6:2,2:0,11:2,1:41,10:2,2:0,22:2,2:0,16:2,1:41,5:2,2:0,5:2,1:41,3:2,1:41,3:2,1:41,8:2,2:0,22:2,2:0,2:2,1:41,19:2,2:0,8:2,1:41,13:2,2:0,15:2,1:41,6:2,2:0,18:2,1:41,3:2,2:0,2:2,1:41,8:2,1:41,10:2,2:0,22:2,2:0,16:2,1:41,5:2,2:0,22:2,50:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,2:0,22:1,25:0",
  "solid": 5337
 },
 {
  "id": "museu",
  "w": 24,
  "h": 20,
  "l": 24,
  "floor": 2,
  "palette": [
   "minecraft:smooth_quartz",
   "chipped:fancy_glowstone_lantern",
   "abyssal_decor:velvet_carpet",
   "minecraft:air",
   "refurbished_furniture:black_sofa[facing=north,shape=left]",
   "refurbished_furniture:black_sofa[facing=north,shape=middle]",
   "decocraft:vending_machine_soda[facing=south]",
   "refurbished_furniture:black_sofa[facing=north,shape=right]",
   "abyssal_decor:velvet_barrier_base[waterlogged=false]",
   "abyssal_decor:velvet_barrier_top[waterlogged=false]",
   "abyssal_decor:velvet_barrier_ribbon[facing=north,waterlogged=false]",
   "abyssal_decor:velvet_barrier_ribbon[facing=south,waterlogged=false]",
   "abyssal_decor:velvet_barrier_ribbon[facing=east,waterlogged=false]",
   "abyssal_decor:velvet_barrier_ribbon[facing=west,waterlogged=false]"
  ],
  "rle": "118:0,1:1,2:0,1:1,20:0,1:1,2:0,1:1,20:0,1:1,2:0,1:1,20:0,1:1,2:0,1:1,20:0,1:1,2:0,1:1,20:0,1:1,2:0,1:1,20:0,1:1,2:0,1:1,20:0,1:1,2:0,1:1,20:0,1:1,2:0,1:1,20:0,1:1,2:0,1:1,20:0,1:1,2:0,1:1,20:0,1:1,2:0,1:1,23:0,1:1,23:0,1:1,23:0,1:1,78:0,8:1,43:0,2:2,12:0,3:3,1:4,4:5,1:6,1:3,2:2,1:3,1:6,4:5,1:7,3:3,2:0,10:3,2:2,10:3,2:0,10:3,2:2,8:3,1:8,1:3,2:0,1:3,1:8,1:3,17:2,1:3,1:2,2:0,1:2,2:3,17:2,1:8,1:2,2:0,1:2,1:8,1:3,17:2,1:3,1:2,2:0,1:2,9:3,2:2,8:3,1:8,1:2,2:0,1:2,1:8,8:3,2:2,9:3,1:2,2:0,1:2,9:3,2:2,8:3,1:8,1:2,2:0,1:2,1:8,8:3,2:2,8:3,1:8,1:2,2:0,1:2,9:3,2:2,9:3,1:2,2:0,1:2,1:8,18:2,1:8,1:2,2:0,1:2,1:3,18:2,1:3,1:2,2:0,1:2,1:8,18:2,1:8,1:2,2:0,1:2,9:3,2:2,9:3,1:2,2:0,1:2,1:8,8:3,2:2,8:3,1:8,1:3,2:0,1:2,9:3,2:2,10:3,2:0,1:2,1:8,6:3,6:2,6:3,1:8,1:3,2:0,1:2,7:3,6:2,8:3,2:0,1:3,1:8,4:3,1:8,1:3,1:8,1:3,2:8,1:3,1:8,1:3,1:8,6:3,2:0,22:3,2:0,7:3,8:2,7:3,36:0,2:3,12:0,22:3,2:0,22:3,2:0,20:3,1:9,1:3,2:0,1:3,1:9,18:3,1:10,1:3,2:0,1:3,1:11,18:3,1:9,1:3,2:0,1:3,1:9,18:3,1:11,1:3,2:0,1:3,1:11,18:3,1:9,1:3,2:0,1:3,1:9,18:3,1:10,1:3,2:0,1:3,1:11,18:3,1:9,1:3,2:0,1:3,1:9,18:3,1:9,1:3,2:0,1:3,1:11,18:3,1:10,1:3,2:0,1:3,1:9,18:3,1:9,1:3,2:0,1:3,1:11,18:3,1:10,1:3,2:0,1:3,1:9,18:3,1:9,1:3,2:0,1:3,1:11,18:3,1:10,1:3,2:0,1:3,1:9,18:3,1:9,1:3,2:0,1:3,1:11,18:3,1:10,1:3,2:0,1:3,1:9,18:3,1:9,1:3,2:0,1:3,1:11,20:3,2:0,1:3,1:9,4:3,1:9,1:12,1:9,1:12,2:9,1:13,1:9,1:13,1:9,6:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,50:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,2:0,22:3,601:0",
  "solid": 3059
 },
 {
  "id": "festa",
  "w": 24,
  "h": 20,
  "l": 24,
  "floor": 7,
  "palette": [
   "minecraft:air",
   "minecraft:white_concrete",
   "minecraft:pink_concrete",
   "minecraft:light_blue_concrete",
   "minecraft:sea_lantern",
   "minecraft:white_wool",
   "minecraft:pink_wool",
   "supplementaries:bunting_pink[axis=x]",
   "supplementaries:bunting_white[axis=x]",
   "supplementaries:bunting_yellow[axis=x]",
   "supplementaries:bunting_light_blue[axis=z]",
   "decocraft:balloon_arch_a_pastel[facing=south]",
   "blocksyouneed_luna:balloon_pink",
   "blocksyouneed_luna:balloon_white",
   "blocksyouneed_luna:balloon_light_blue",
   "bakery:strawberry_cake",
   "bakery:chocolate_cake",
   "bakery:bundt_cake",
   "bakery:apple_cupcake_block",
   "cluttered:teddy_bear[facing=south,waterlogged=false]",
   "cluttered:garland_starry[facing=south,offset=center,waterlogged=false]",
   "minecraft:chest",
   "minecraft:red_concrete",
   "minecraft:orange_concrete",
   "minecraft:yellow_concrete",
   "minecraft:lime_concrete",
   "minecraft:green_concrete",
   "minecraft:cyan_concrete",
   "minecraft:light_blue_concrete",
   "minecraft:blue_concrete",
   "minecraft:purple_concrete",
   "minecraft:magenta_concrete",
   "minecraft:pink_concrete",
   "minecraft:white_concrete"
  ],
  "rle": "25:2,1:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,1:6,2:2,1:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,1:5,2:2,1:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,1:5,2:2,1:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,1:6,2:2,1:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,1:6,2:2,1:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,1:5,2:2,1:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,1:5,2:2,1:5,2:6,2:5,2:6,1:22,2:26,1:30,1:24,1:32,1:28,1:33,2:5,2:6,2:5,1:6,2:2,1:5,2:6,2:5,2:6,1:32,1:33,1:26,3:30,1:32,1:22,2:5,2:6,2:5,1:6,2:2,1:6,2:5,2:6,2:5,1:30,2:22,1:29,1:26,1:31,2:26,2:6,2:5,2:6,1:5,2:2,1:6,2:5,2:6,2:5,1:23,1:28,1:23,1:26,1:31,1:24,1:33,1:31,2:6,2:5,2:6,1:5,2:2,1:5,2:6,2:5,2:6,1:31,1:23,1:22,1:28,1:23,1:22,1:31,1:29,2:5,2:6,2:5,1:6,2:2,1:5,2:6,2:5,2:6,1:25,1:28,1:31,1:29,1:33,1:30,1:23,1:22,2:5,2:6,2:5,1:6,2:2,1:6,2:5,2:6,2:5,1:24,1:32,1:33,1:26,1:25,1:33,1:23,1:22,2:6,2:5,2:6,1:5,2:2,1:6,2:5,2:6,2:5,1:24,1:25,1:26,1:30,1:33,1:28,2:27,2:6,2:5,2:6,1:5,2:2,1:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,1:6,2:2,1:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,1:6,2:2,1:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,1:5,2:2,1:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,1:5,2:2,1:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,1:6,2:2,1:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,1:6,2:2,1:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,2:5,2:6,1:5,35:2,4:0,11:2,22:0,2:2,1:0,1:21,16:0,3:1,1:0,2:2,18:0,3:1,1:0,2:2,3:0,1:11,14:0,3:1,1:0,2:2,22:0,2:2,22:0,2:2,6:0,10:1,6:0,2:2,6:0,1:1,8:0,1:1,6:0,2:2,6:0,1:1,8:0,1:1,6:0,1:2,7:0,1:1,8:0,1:1,14:0,1:1,8:0,1:1,14:0,1:1,8:0,1:1,14:0,1:1,8:0,1:1,7:0,1:2,6:0,1:1,8:0,1:1,6:0,2:2,6:0,1:1,8:0,1:1,6:0,2:2,6:0,10:1,6:0,2:2,22:0,2:2,22:0,2:2,18:0,1:11,3:0,2:2,2:0,1:19,16:0,1:19,2:0,2:2,1:0,1:21,9:0,1:19,8:0,1:21,1:0,2:2,22:0,11:2,4:0,20:2,4:0,11:2,22:0,2:2,18:0,1:15,1:16,1:17,1:0,2:2,22:0,2:2,18:0,2:18,2:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,1:2,96:0,1:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,11:2,4:0,20:2,4:0,11:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,1:2,96:0,1:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,11:2,4:0,20:2,4:0,11:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,1:2,96:0,1:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,11:2,4:0,35:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,1:0,1:13,18:0,1:14,1:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,1:0,1:12,18:0,1:14,1:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,50:2,6:0,1:20,5:0,1:20,5:0,1:20,3:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,2:0,1:12,19:0,2:2,1:0,1:14,18:0,1:14,1:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,20:0,1:14,1:0,2:2,2:0,1:12,19:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,50:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,2:2,22:0,25:2,25:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,2:3,22:0,25:3,25:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,50:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,50:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,50:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,50:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,50:1,22:0,2:1,4:0,1:7,5:0,1:8,5:0,1:9,5:0,2:1,4:0,1:8,5:0,1:9,5:0,1:10,5:0,2:1,4:0,1:9,5:0,1:10,5:0,1:7,5:0,2:1,1:0,1:9,1:10,1:7,1:10,1:9,1:10,1:7,1:8,1:9,2:7,1:8,1:9,1:10,1:7,1:8,1:9,1:10,1:7,1:8,1:0,2:1,4:0,1:7,5:0,1:8,5:0,1:9,5:0,2:1,4:0,1:8,5:0,1:9,5:0,1:10,5:0,2:1,4:0,1:9,5:0,1:10,5:0,1:7,5:0,2:1,4:0,1:10,5:0,1:7,5:0,1:8,5:0,2:1,4:0,1:7,5:0,1:8,5:0,1:9,5:0,2:1,1:0,1:10,1:7,2:8,1:10,1:7,1:8,1:9,1:10,1:9,1:8,1:9,1:10,1:7,1:8,2:10,1:7,1:8,1:9,1:0,2:1,4:0,1:9,5:0,1:10,5:0,1:7,5:0,2:1,4:0,1:10,5:0,1:7,5:0,1:8,5:0,2:1,4:0,1:7,5:0,1:8,5:0,1:9,5:0,2:1,4:0,1:8,5:0,1:9,5:0,1:10,5:0,2:1,4:0,1:9,5:0,1:10,5:0,1:7,5:0,2:1,1:0,1:7,1:8,1:9,1:10,1:7,1:8,1:9,1:10,2:7,1:9,1:10,1:7,1:8,1:9,1:8,1:7,1:8,1:9,1:10,1:0,2:1,4:0,1:7,5:0,1:8,5:0,1:9,5:0,2:1,4:0,1:8,5:0,1:9,5:0,1:10,5:0,2:1,4:0,1:9,5:0,1:10,5:0,1:7,5:0,2:1,4:0,1:10,5:0,1:7,5:0,1:8,5:0,2:1,22:0,50:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,50:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,50:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,2:1,22:0,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,75:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,3:1,1:4,25:1",
  "solid": 3409,
  "loot": {
   "minecraft:chest": "dreammaze:chests/aniversario"
  }
 }
]   // injetado pelo build_data.py a partir dos .schem
  // material do andar inteiro (parede + chao + teto). Pode ser mistura.
  // andar 2 = bookshelf | andar 3 = smooth_quartz | andar 4 = deepslate
  var FLOOR_MIX = {
    1: [{ id: 'minecraft:bookshelf', w: 100 }],
    2: [{ id: 'minecraft:smooth_quartz', w: 100 }],
    3: [{ id: 'minecraft:deepslate_bricks', w: 50 },
        { id: 'minecraft:cracked_deepslate_bricks', w: 50 }],
    // andar 5: tudo de spruce_planks, corredor de 1 bloco (ver NARROW_FLOOR)
    4: [{ id: 'minecraft:spruce_planks', w: 100 }],
    // andar 6: caverna (pedra/andesito/calcite/tufo/cascalho + minerios)
    5: [{ id: 'minecraft:stone', w: 34 },
        { id: 'minecraft:andesite', w: 24 },
        { id: 'minecraft:calcite', w: 14 },
        { id: 'minecraft:tuff', w: 14 },
        { id: 'minecraft:gravel', w: 6 },
        { id: 'minecraft:coal_ore', w: 5 },
        { id: 'minecraft:iron_ore', w: 3 }],
    // andar 8: aniversario/playroom -- parede acolchoada rosa e branca
    7: [{ id: 'minecraft:white_concrete', w: 56 },
        { id: 'minecraft:pink_concrete', w: 44 }]
  }

  var NARROW_FLOOR = 4        // andar 5: corredores de 1 bloco
  var SEWAGE_Y0 = -22         // esgoto: piso (abaixo do Y:0)
  var SEWAGE_TOP = -1         // esgoto: teto, logo abaixo da laje do andar 1
  var SEWAGE_STEP = 12        // ritmo dos pilares/canais
  var TREE_FLOOR = 5          // andar 6: caverna com carvalhos

  // ---- animacao de parede -------------------------------------------------
  var ANIM_LAYER_EVERY = 2    // ticks por camada (20 camadas = 2 s no total)

  var SCAN_R = 6              // raio (chunks) que acompanha o jogador (era 8)
  var SHIFT_PERIOD = 6000     // 5 min entre ondas de parede (era 40 s)
  var SHIFT_COOLDOWN = 7200   // 6 min por jogador (era 25 s)
  var SHIFT_WAVE = 2          // paredes que fecham na onda (e reabrem 5 s depois)
  var SHIFT_REOPEN = 100      // ticks ate reabrir (5 s)
  var SHIFT_MAX_DIST = 6      // raio em celulas ao redor do jogador (era 4)
  var BUILD_BUDGET_MS = 28    // orcamento por tick para construir chunk-andares (era 12)
  var BUILD_MAX_PER_TICK = 6  // teto de chunk-andares por tick (~1k blocos cada)

  // anel de 8 posicoes ao redor da coluna central do poco (ordem horaria)
  var RINGX = [0, 1, 2, 2, 2, 1, 0, 0]
  var RINGZ = [0, 0, 0, 1, 2, 2, 2, 1]

  // ------------------------------------------------------------- wrappers ---
  var BP = Java.loadClass('net.minecraft.core.BlockPos')
  var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
  var REG = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
  var CHUNK_PKT = null
  try { CHUNK_PKT = Java.loadClass('net.minecraft.network.protocol.game.ClientboundLevelChunkWithLightPacket') } catch (e) {
    console.error('[DreamMaze] sem ClientboundLevelChunkWithLightPacket: ' + e)
  }

  function stateOf(id) {
    try {
      var b = REG.BLOCK.get(RL.parse(id))
      return b == null ? null : b.defaultBlockState()
    } catch (e) {
      console.error('[DreamMaze] blockstate falhou para ' + id + ': ' + e)
      return null
    }
  }

  // aplica uma propriedade do blockstate ("facing=east") num BlockState
  function applyProp(st, nome, valor) {
    try {
      var def = st.getBlock().getStateDefinition()
      var prop = def.getProperty(nome)
      if (!prop) return st
      var it = prop.getPossibleValues().iterator()
      while (it.hasNext()) {
        var v = it.next()
        if (String(v) === valor) return st.setValue(prop, v)
      }
    } catch (e) { }
    return st
  }

  // aceita o estado completo, com ou sem [propriedades]
  function stateOfSpec(spec) {
    var spec2 = String(spec)
    var i = spec2.indexOf('[')
    if (i < 0) return stateOf(spec2)
    var st = stateOf(spec2.substring(0, i))
    if (!st) return null
    try {
      var fim = spec2.lastIndexOf(']')
      var inner = spec2.substring(i + 1, fim > i ? fim : spec2.length)
      var parts = inner.split(',')
      for (var k = 0; k < parts.length; k++) {
        var eq = parts[k].indexOf('=')
        if (eq < 0) continue
        st = applyProp(st, parts[k].substring(0, eq), parts[k].substring(eq + 1))
      }
    } catch (e) { }
    return st
  }

  var AIR = stateOf('minecraft:air')
  var SEW_FLOOR = [
    stateOf('minecraft:mud_bricks'), stateOf('minecraft:stone_bricks'),
    stateOf('minecraft:cracked_stone_bricks'), stateOf('minecraft:deepslate_tiles')
  ]
  var SEW_CEIL = stateOf('minecraft:stone_bricks')
  var SEW_PILLAR = stateOf('minecraft:deepslate_tiles')
  var SEW_WATER = stateOf('minecraft:water')
  var SEW_LIGHT = stateOf('minecraft:lantern')
  for (var fmk in FLOOR_MIX) {
    var fmix = FLOOR_MIX[fmk]
    for (var fmi = 0; fmi < fmix.length; fmi++) fmix[fmi].st = stateOf(fmix[fmi].id)
  }
  var SLAB = stateOf('minecraft:stone_brick_slab')   // default = type=bottom (degrau 0,5)
  // Mistura FINA (sal e pimenta) das 3 variacoes de stone brick. Antes era
  // faixa: o hash (x*31 + z*17 + y*7) criava diagonais de uma variacao so.
  var WALL_MIX = [
    { id: 'minecraft:stone_bricks', w: 34 },
    { id: 'minecraft:mossy_stone_bricks', w: 33 },
    { id: 'minecraft:cracked_stone_bricks', w: 33 }
  ]
  var WALL_STATES = []
  for (var wmi = 0; wmi < WALL_MIX.length; wmi++) {
    WALL_MIX[wmi].st = stateOf(WALL_MIX[wmi].id)
    WALL_STATES.push(WALL_MIX[wmi].st)
  }
  var BRICKS = WALL_STATES

  // ------------------------------------------------------- utilidades num ---
  function mod(a, n) { return ((a % n) + n) % n }

  // o jogador tem OP (nivel 2)? vale para suikkj e para qualquer outro opado.
  function isOp(player) {
    if (!player) return false
    try { return !!player.hasPermissions(OP_LEVEL) } catch (e) { }
    // fallback: lista de OPs do servidor, caso a wrapper nao exponha hasPermissions
    try {
      var srv = player.level.getServer()
      if (srv) {
        var pl = srv.getPlayerList()
        var gp = null
        try { gp = player.getGameProfile() } catch (e3) { gp = player.gameProfile }
        if (gp && pl.isOp(gp)) return true
      }
    } catch (e2) { }
    return false
  }

  // multiplicacao 32 bits exata SEM Math.imul (o Rhino do KubeJS pode nao ter)
  function mul32(a, b) {
    a = a >>> 0
    b = b >>> 0
    var aLo = a & 0xffff, aHi = a >>> 16
    var bLo = b & 0xffff, bHi = b >>> 16
    var mid = ((aLo * bHi) + (aHi * bLo)) & 0xffff
    return ((aLo * bLo) + (mid * 65536)) >>> 0
  }

  function xs32(s) {
    s = s >>> 0
    s = (s ^ (s << 13)) >>> 0
    s = (s ^ (s >>> 17)) >>> 0
    s = (s ^ (s << 5)) >>> 0
    return s >>> 0
  }

  function mix32(h, v) { return mul32((h ^ (v >>> 0)) >>> 0, 16777619) }

  function seedOf(tx, tz, f, salt) {
    var h = 0x811C9DC5
    h = mix32(h, tx | 0)
    h = mix32(h, tz | 0)
    h = mix32(h, f | 0)
    h = mix32(h, salt | 0)
    h = (h ^ (h >>> 15)) >>> 0
    return h >>> 0
  }

  // -------------------------------------------------------------- estado ----
  var DMZ = null
  try { DMZ = global.dreammaze } catch (e) { DMZ = null }
  if (!DMZ) {
    console.error('[DreamMaze] global.dreammaze ausente: startup_scripts/dreammaze_boot.js nao rodou')
    return
  }
  DMZ.mods = DMZ.mods || {}
  DMZ.eff = DMZ.eff || {}
  DMZ.effCount = DMZ.effCount | 0
  DMZ.gen = DMZ.gen || {}
  DMZ.genN = DMZ.genN | 0
  DMZ.stairs = DMZ.stairs || {}
  DMZ.stairN = DMZ.stairN | 0
  DMZ.session = DMZ.session || {}
  DMZ.built = DMZ.built || {}
  DMZ.plates = DMZ.plates || {}
  DMZ.builtCount = DMZ.builtCount | 0
  DMZ.ver = DMZ.ver || {}
  DMZ.stats = DMZ.stats || { ev: 0, enq: 0, built: 0, miss: 0, skip: 0, err: 0 }
  DMZ.queue = DMZ.queue || {}
  DMZ.queueN = DMZ.queueN | 0
  DMZ.noFly = DMZ.noFly || {}
  DMZ.flyGiven = DMZ.flyGiven || {}
  DMZ.breakMsg = DMZ.breakMsg || {}
  DMZ.roomCache = DMZ.roomCache || {}
  DMZ.roomN = DMZ.roomN | 0
  DMZ.anims = DMZ.anims || []
  DMZ.paintQ = DMZ.paintQ || []
  DMZ.roomsPlaced = DMZ.roomsPlaced || {}
  DMZ.placed = DMZ.placed || {}
  DMZ.placedN = DMZ.placedN | 0
  DMZ.rgen = DMZ.rgen || {}
  DMZ.remodel = DMZ.remodel || null
  DMZ.remodelSalt = DMZ.remodelSalt | 0
  DMZ.fine = DMZ.fine || {}
  DMZ.fineN = DMZ.fineN | 0
  if (DMZ.wallsEnabled === undefined) DMZ.wallsEnabled = true
  if (DMZ.modsVer !== 2) { DMZ.mods = {}; DMZ.modsVer = 2 }
  DMZ.VERSION = 2

  // =========================================================== GERADOR ======
  // bits[j*CELLS+i]: bit 1 = parede OESTE da celula (i,j) aberta
  //                  bit 2 = parede NORTE da celula (i,j) aberta

  function degreeOf(bits, i, j) {
    var d = 0
    if (i > 0 && (bits[j * CELLS + i] & 1)) d++
    if (i < CELLS - 1 && (bits[j * CELLS + i + 1] & 1)) d++
    if (j > 0 && (bits[j * CELLS + i] & 2)) d++
    if (j < CELLS - 1 && (bits[(j + 1) * CELLS + i] & 2)) d++
    return d
  }

  // recursive backtracker iterativo (labirinto perfeito) + braid + portas de emenda
  function makeBits(tx, tz, f, salt) {
    var st = seedOf(tx, tz, f, 0x2E00 + (salt | 0) * 7919) || 1
    var n = CELLS * CELLS
    var bits = new Array(n)
    var seen = new Array(n)
    var stack = new Array(n)
    // ATENCAO: neste Rhino `var` e BLOCK-SCOPED (var dentro de while/if nao existe
    // depois do bloco), entao i/j/k ficam declarados aqui, no topo da funcao.
    var k, i, j
    for (k = 0; k < n; k++) { bits[k] = 0; seen[k] = 0 }
    var sp = 0
    stack[sp++] = 0
    seen[0] = 1

    while (sp > 0) {
      var cur = stack[sp - 1]
      i = cur % CELLS
      j = (cur / CELLS) | 0
      var o = []
      if (i > 0 && !seen[cur - 1]) o.push(0)              // oeste
      if (i < CELLS - 1 && !seen[cur + 1]) o.push(1)      // leste
      if (j > 0 && !seen[cur - CELLS]) o.push(2)          // norte
      if (j < CELLS - 1 && !seen[cur + CELLS]) o.push(3)  // sul
      if (o.length === 0) { sp--; continue }
      st = xs32(st)
      var pick = o[st % o.length]
      var nxt
      if (pick === 0) { bits[cur] |= 1; nxt = cur - 1 }
      else if (pick === 1) { nxt = cur + 1; bits[nxt] |= 1 }
      else if (pick === 2) { bits[cur] |= 2; nxt = cur - CELLS }
      else { nxt = cur + CELLS; bits[nxt] |= 2 }
      seen[nxt] = 1
      stack[sp++] = nxt
    }

    // braid: fecha aresta em 15% dos becos (o resto fica beco sem saida = mais dificil)
    for (j = 0; j < CELLS; j++) {
      for (i = 0; i < CELLS; i++) {
        if (degreeOf(bits, i, j) !== 1) continue
        st = xs32(st)
        if ((st % 100) < 85) continue
        var c = []
        if (i > 0 && !(bits[j * CELLS + i] & 1)) c.push(0)
        if (i < CELLS - 1 && !(bits[j * CELLS + i + 1] & 1)) c.push(1)
        if (j > 0 && !(bits[j * CELLS + i] & 2)) c.push(2)
        if (j < CELLS - 1 && !(bits[(j + 1) * CELLS + i] & 2)) c.push(3)
        if (c.length === 0) continue
        st = xs32(st)
        var op = c[st % c.length]
        if (op === 0) bits[j * CELLS + i] |= 1
        else if (op === 1) bits[j * CELLS + i + 1] |= 1
        else if (op === 2) bits[j * CELLS + i] |= 2
        else bits[(j + 1) * CELLS + i] |= 2
      }
    }

    // portas de emenda: a parede da borda oeste/norte pertence a ESTE tile,
    // entao basta abrir algumas aqui para nunca separar tile vizinho
    for (j = 0; j < CELLS; j++) {
      if ((seedOf(tx, tz, j, 0xA11) & 3) === 0) bits[j * CELLS] |= 1
    }
    for (i = 0; i < CELLS; i++) {
      if ((seedOf(tx, tz, i, 0xB22) & 3) === 0) bits[i] |= 2
    }
    return bits
  }

  function genBits(tx, tz, f) {
    var key = tx + '|' + tz + '|' + f
    var rg = DMZ.rgen[key]
    if (rg) return rg
    var hit = DMZ.gen[key]
    if (hit) return hit
    var b = makeBits(tx, tz, f)
    if (DMZ.genN > 400) { DMZ.gen = {}; DMZ.genN = 0 }
    DMZ.gen[key] = b
    DMZ.genN++
    return b
  }

  function modKey(tx, tz, f, axis, i, j) {
    return tx + ',' + tz + ',' + f + ',' + axis + ',' + i + ',' + j
  }

  // bits com overlay das paredes movidas
  function effBits(tx, tz, f) {
    var key = tx + '|' + tz + '|' + f
    var hit = DMZ.eff[key]
    if (hit) return hit
    var out = genBits(tx, tz, f).slice(0)
    var pre = tx + ',' + tz + ',' + f + ','
    for (var k in DMZ.mods) {
      if (k.lastIndexOf(pre, 0) === 0) {
        var p = k.split(',')
        var pi = +p[4]
        var pj = +p[5]
        if (pi < 0 || pi >= CELLS || pj < 0 || pj >= CELLS) continue
        var idx = pj * CELLS + pi
        var bit = p[3] === 'W' ? 1 : 2
        if (DMZ.mods[k]) out[idx] = out[idx] | bit
        else out[idx] = out[idx] & ~bit
      }
    }
    if (DMZ.effCount > 256) { DMZ.eff = {}; DMZ.effCount = 0 }
    DMZ.eff[key] = out
    DMZ.effCount++
    return out
  }

  // ------------------------------------------------------------- geometria --
  // parede = linha de 1 bloco em mod(coord, CELLP) == 0, se aquela aresta fecha
  // ---------- andar 5: labirinto 1x1 (corredor 1, parede 1) ---------------
  // Malha fina de passo 2: no em (par,par), aresta em (impar,par)/(par,impar),
  // canto sempre macico. O labirinto e gerado por TILE (192x192 nos) com wrap,
  // igual ao macro, entao a emenda entre tiles fecha e o andar fica conectado.
  var FINE_PITCH = 2
  var FINE_CELLS = TILE / FINE_PITCH      // 192 nos por eixo do tile

  function fineBits(tx, tz) {
    var key = tx + '|' + tz
    var hit = DMZ.fine[key]
    if (hit) return hit
    var N = FINE_CELLS
    var n = N * N
    var bits = new Array(n)      // 1 = aresta leste, 2 = aresta sul
    var seen = new Array(n)
    var stack = new Array(n)
    var st = seedOf(tx, tz, NARROW_FLOOR, 0xF17E) || 1
    var k, i, j
    for (k = 0; k < n; k++) { bits[k] = 0; seen[k] = 0 }
    var sp = 0
    stack[sp++] = 0
    seen[0] = 1
    var guard = 0
    var lim = n * 8
    while (sp > 0 && guard < lim) {
      guard++
      var cur = stack[sp - 1]
      i = cur % N
      j = (cur / N) | 0
      var w = j * N + ((i + N - 1) % N)
      var e = j * N + ((i + 1) % N)
      var nr = ((j + N - 1) % N) * N + i
      var sr = ((j + 1) % N) * N + i
      var cand = []
      if (!seen[w]) cand.push(0)
      if (!seen[e]) cand.push(1)
      if (!seen[nr]) cand.push(2)
      if (!seen[sr]) cand.push(3)
      if (!cand.length) { sp--; continue }
      st = xs32(st)
      var pick = cand[st % cand.length]
      var nb
      if (pick === 0) { bits[w] = bits[w] | 1; nb = w }
      else if (pick === 1) { bits[cur] = bits[cur] | 1; nb = e }
      else if (pick === 2) { bits[nr] = bits[nr] | 2; nb = nr }
      else { bits[cur] = bits[cur] | 2; nb = sr }
      seen[nb] = 1
      stack[sp++] = nb
    }
    if (DMZ.fineN > 12) { DMZ.fine = {}; DMZ.fineN = 0 }
    DMZ.fine[key] = bits
    DMZ.fineN++
    return bits
  }

  function fineOpen(x, z, tx, tz) {
    var lx = mod(x, FINE_PITCH)
    var lz = mod(z, FINE_PITCH)
    if (lx === 1 && lz === 1) return false                 // canto
    var c = mod(Math.floor(x / FINE_PITCH), FINE_CELLS)
    var d = mod(Math.floor(z / FINE_PITCH), FINE_CELLS)
    if (lx === 0 && lz === 0) return true                  // no
    var bits = fineBits(tx, tz)
    var b = bits[d * FINE_CELLS + c]
    if (lx === 1) return (b & 1) !== 0                     // aresta leste
    return (b & 2) !== 0                                   // aresta sul
  }

  function wallAt(x, z, bits, f, tx, tz) {
    var lx = mod(x, TILE)
    var lz = mod(z, TILE)
    var ax = lx % CELLP
    var az = lz % CELLP
    if (f === NARROW_FLOOR) {
      if (fineOpen(x, z, tx, tz)) return false
      // poco de escada: 3x3 no canto + duas arestas ligando ao no (4,4)
      var sc2 = null
      try { sc2 = stairCells(tx, tz, f) } catch (e) { sc2 = null }
      if (sc2 && sc2.length) {
        var ci2 = Math.floor(mod(x, TILE) / CELLP)
        var cj2 = Math.floor(mod(z, TILE) / CELLP)
        for (var s2 = 0; s2 < sc2.length; s2++) {
          if (sc2[s2][0] !== ci2 || sc2[s2][1] !== cj2) continue
          if (ax >= 1 && ax <= 3 && az >= 1 && az <= 3) return false
          if (ax === 3 && az === 2) return false
          if (ax === 4 && az === 3) return false
          break
        }
      }
      return true
    }
    if (ax === 0) {
      var i = (lx / CELLP) | 0
      if (az === 0) return true
      var j = (lz / CELLP) | 0
      return (bits[j * CELLS + i] & 1) === 0
    }
    if (az === 0) {
      var i2 = (lx / CELLP) | 0
      var j2 = (lz / CELLP) | 0
      return (bits[j2 * CELLS + i2] & 2) === 0
    }
    return false
  }

  function cellOf(x, z) {
    return [(mod(x, TILE) / CELLP) | 0, (mod(z, TILE) / CELLP) | 0]
  }

  // 6 pocos por (tile, andar); o andar de cima (FLOORS-1) nao tem escada pra cima
  function stairCells(tx, tz, f) {
    var key = tx + '|' + tz + '|' + f
    var hit = DMZ.stairs[key]
    if (hit) return hit
    var out = []
    if (f < FLOORS - 1) {
      var bits = genBits(tx, tz, f)     // grade BASE: parede movel nao muda a escada de lugar
      var st = seedOf(tx, tz, f, 0x5EED) || 1
      var tries = 0
      while (out.length < STAIRS_PER_TILE && tries < 3000) {
        tries++
        st = xs32(st)
        var ci = st % CELLS
        st = xs32(st)
        var cj = st % CELLS
        if (degreeOf(bits, ci, cj) > 2) continue
        var dup = false
        for (var q = 0; q < out.length; q++) {
          if (out[q][0] === ci && out[q][1] === cj) dup = true
        }
        if (dup) continue
        out.push([ci, cj])
      }
    }
    if (DMZ.stairN > 400) { DMZ.stairs = {}; DMZ.stairN = 0 }
    DMZ.stairs[key] = out
    DMZ.stairN++
    return out
  }

  // (x,z) e um dos 8 blocos do anel do poco (onde a laje da espiral passa)?
  function stairHoleAt(x, z, f, tx, tz) {
    if (f < 0 || f >= FLOORS) return false
    var sc = stairCells(tx, tz, f)
    if (!sc.length) return false
    var c = cellOf(x, z)
    for (var s = 0; s < sc.length; s++) {
      if (sc[s][0] !== c[0] || sc[s][1] !== c[1]) continue
      var lx = mod(x, TILE) % CELLP
      var lz = mod(z, TILE) % CELLP
      if (lx < 1 || lx > 3 || lz < 1 || lz > 3) return false
      return !(lx === 2 && lz === 2)          // centro = coluna macica, nao e furo
    }
    return false
  }

  // (x,z) esta no nucleo 3x3 de algum poco do andar f?
  function isStairCore(x, z, f, tx, tz) {
    if (f < 0 || f >= FLOORS) return false
    var sc = stairCells(tx, tz, f)
    if (!sc.length) return false
    var c = cellOf(x, z)
    for (var s = 0; s < sc.length; s++) {
      if (sc[s][0] !== c[0] || sc[s][1] !== c[1]) continue
      var lx = mod(x, TILE) % CELLP
      var lz = mod(z, TILE) % CELLP
      return lx >= 1 && lx <= 3 && lz >= 1 && lz <= 3
    }
    return false
  }

  // --------------------------------------------------------------- escrita --
  // Mistura unica para parede, chao e teto: stone_bricks, mossy, cracked e
  // moss_block (o "verde" da pedra). y entra na conta para o bloco variar entre
  // a parede e a laje da mesma coluna.
  // hash 3D de verdade: cada bloco e independente dos vizinhos, sem faixa
  function hash3(x, y, z, salt) {
    var h = (mul32(x | 0, 0x27D4EB2D) ^ mul32(z | 0, 0x165667B1) ^
      mul32(y | 0, 0x9E3779B1) ^ (salt | 0)) >>> 0
    h = (h ^ (h >>> 15)) >>> 0
    h = mul32(h, 0x85EBCA6B)
    h = (h ^ (h >>> 13)) >>> 0
    h = mul32(h, 0xC2B2AE35)
    return (h ^ (h >>> 16)) >>> 0
  }

  function pickMix(mix, x, y, z, salt) {
    if (mix.length === 1) return mix[0].st
    var r = hash3(x, y, z, salt) % 100
    for (var mi2 = 0; mi2 < mix.length; mi2++) {
      r -= mix[mi2].w
      if (r < 0) return mix[mi2].st
    }
    return mix[mix.length - 1].st
  }

  function brickFor(x, y, z, f) {
    var mix = (f !== undefined) ? FLOOR_MIX[f] : null
    if (!mix) mix = WALL_MIX
    return pickMix(mix, x, y, z, 0x51 + (f | 0) * 131) || BRICKS[0]
  }

  // ---------------------------------------------------------- SALAS -------
  // bloco da sala -> tabela de loot (bau vira bau de loot)
  var ROOM_LOOT = { 'minecraft:chest': 'dreammaze:chests/biblioteca' }
  var roomLootIdx = {}     // id -> { indiceDaPaleta: tabela }
  var roomStates = {}      // id -> [BlockState]
  var roomBlocks = {}      // id -> [indice da paleta] (decodificado do RLE)
  var ROOM_BY_FLOOR = {}
  for (var rd = 0; rd < ROOMS_DEF.length; rd++) ROOM_BY_FLOOR[ROOMS_DEF[rd].floor] = ROOMS_DEF[rd]

  function decodeRoom(def) {
    if (roomBlocks[def.id]) return
    var pal = []
    for (var i = 0; i < def.palette.length; i++) pal.push(stateOfSpec(def.palette[i]))
    roomStates[def.id] = pal
    var lootMap = {}
    for (var li = 0; li < def.palette.length; li++) {
      var base = String(def.palette[li]).split('[')[0]
      // sala pode trazer a propria tabela (def.loot); senao usa a global
      var lt = (def.loot && def.loot[base]) || ROOM_LOOT[base]
      if (lt) lootMap[li] = lt
    }
    roomLootIdx[def.id] = lootMap
    var n = def.w * def.h * def.l
    var arr = new Array(n)
    var parts = def.rle.split(',')
    var k = 0
    var p, bits, c, v, r
    for (p = 0; p < parts.length; p++) {
      bits = parts[p].split(':')
      c = parseInt(bits[0], 10)
      v = parseInt(bits[1], 10)
      for (r = 0; r < c; r++) { arr[k++] = v }
    }
    roomBlocks[def.id] = arr
    var faltando = 0
    for (var q = 0; q < pal.length; q++) if (!pal[q]) faltando++
    if (faltando > 0) {
      console.warn('[DreamMaze] sala ' + def.id + ': ' + faltando +
        ' bloco(s) nao existem neste pack e viraram ar')
    }
  }

  // sala sorteada para (regiao, andar)? determinista, 3% por regiao/andar
  function roomAt(rx, rz, f) {
    var def = ROOM_BY_FLOOR[f]
    if (!def) return null
    var key = rx + '_' + rz + '_' + f
    if (DMZ.roomCache[key] !== undefined) return DMZ.roomCache[key]
    var out = null
    var h = seedOf(rx, rz, f, 0x5A1A)
    if ((h % 100) < ROOM_CHANCE) {
      var bx = Math.ceil((rx * ROOM_REGION) / CELLP) * CELLP
      var bz = Math.ceil((rz * ROOM_REGION) / CELLP) * CELLP
      var k1 = (h >>> 9) % 9
      var k2 = (h >>> 17) % 9
      out = { id: def.id, ox: bx + k1 * CELLP, oz: bz + k2 * CELLP, w: def.w, h: def.h, l: def.l }
    }
    if (DMZ.roomN > 400) { DMZ.roomCache = {}; DMZ.roomN = 0 }
    DMZ.roomCache[key] = out
    DMZ.roomN++
    return out
  }

  // salas que podem alcancar (x,z) no andar f (4 regioes vizinhas)
  function roomsNear(x, z, f) {
    var out = []
    var rx0 = Math.floor((x - ROOM_REGION) / ROOM_REGION)
    var rx1 = Math.floor(x / ROOM_REGION)
    var rz0 = Math.floor((z - ROOM_REGION) / ROOM_REGION)
    var rz1 = Math.floor(z / ROOM_REGION)
    var rx, rz, r
    for (rx = rx0; rx <= rx1; rx++) {
      for (rz = rz0; rz <= rz1; rz++) {
        r = roomAt(rx, rz, f)
        if (r) out.push(r)
      }
    }
    return out
  }

  function inRoom(rooms, x, z) {
    var i, r
    for (i = 0; i < rooms.length; i++) {
      r = rooms[i]
      if (x >= r.ox && x < r.ox + r.w && z >= r.oz && z < r.oz + r.l) return r
    }
    return null
  }

  // aresta aberta do labirinto? (trata sala que cruza fronteira de tile)
  function edgeIsOpen(x, z, f, vertical) {
    var tx = Math.floor(x / TILE)
    var tz = Math.floor(z / TILE)
    var i = Math.floor(mod(x, TILE) / CELLP)
    var j = Math.floor(mod(z, TILE) / CELLP)
    if (i >= CELLS) { i = 0; tx++ }
    if (j >= CELLS) { j = 0; tz++ }
    var bits = effBits(tx, tz, f)
    if (j < 0 || j >= CELLS || i < 0 || i >= CELLS) return false
    return vertical ? ((bits[j * CELLS + i] & 1) !== 0) : ((bits[j * CELLS + i] & 2) !== 0)
  }

  // cava uma caixa (portas), so a fatia deste chunk
  function carveBox(level, x0, y0, z0, x1, y1, z1, cx, cz) {
    var bx = cx * 16
    var bz = cz * 16
    var ax = Math.max(x0, bx)
    var tx2 = Math.min(x1, bx + 15)
    var az = Math.max(z0, bz)
    var tz2 = Math.min(z1, bz + 15)
    var x, z, y
    for (x = ax; x <= tx2; x++) {
      for (z = az; z <= tz2; z++) {
        for (y = y0; y <= y1; y++) {
          level.setBlock(new BP(x, y, z), AIR, 2)
        }
      }
    }
  }

  // cola a fatia da sala que cai neste chunk e abre as portas
  function pasteRoom(level, r, cx, cz, f) {
    var def = ROOM_BY_FLOOR[f]
    decodeRoom(def)
    var arr = roomBlocks[r.id]
    var pal = roomStates[r.id]
    var lootMap = roomLootIdx[r.id] || {}
    var bx = cx * 16
    var bz = cz * 16
    var y0 = f * FPITCH + 1
    var x, z, ry, lx, lz
    for (lz = 0; lz < 16; lz++) {
      z = bz + lz
      var rz2 = z - r.oz
      if (rz2 < 0 || rz2 >= r.l) continue
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        var rx2 = x - r.ox
        if (rx2 < 0 || rx2 >= r.w) continue
        for (ry = 0; ry < r.h; ry++) {
          var v = arr[(ry * r.l + rz2) * r.w + rx2]
          var st = pal[v]
          if (!st) continue
          level.setBlock(new BP(x, y0 + ry, z), st, 2)
          var lt = lootMap[v]
          if (lt) attachLoot(level, x, y0 + ry, z, lt)
        }
      }
    }
    // sela a fresta de 1 bloco entre o teto da sala e a laje do labirinto
    var sy = y0 + r.h
    for (lz = 0; lz < 16; lz++) {
      z = bz + lz
      var rz3 = z - r.oz
      if (rz3 < 0 || rz3 >= r.l) continue
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        var rx3 = x - r.ox
        if (rx3 < 0 || rx3 >= r.w) continue
        if (!(rx3 === 0 || rx3 === r.w - 1 || rz3 === 0 || rz3 === r.l - 1)) continue
        level.setBlock(new BP(x, sy, z), brickFor(x, sy, z, f), 2)
      }
    }
    // portas: cada aresta ABERTA do labirinto que encosta na sala ganha um vao
    var d0 = y0 + 1
    var d1 = y0 + 4
    var k, zc, xc
    var portas = 0
    for (k = 0; k < 2; k++) {
      // oeste: parede em x = ox (a sala tem a propria parede ali)
      zc = r.oz + k * CELLP + 6
      if (edgeIsOpen(r.ox, zc, f, true)) {
        carveBox(level, r.ox, d0, zc - 1, r.ox, d1, zc + 1, cx, cz)
        portas++
      }
      // leste: parede do labirinto em x = ox + 24, sala tem parede em ox + 23
      zc = r.oz + k * CELLP + 6
      if (edgeIsOpen(r.ox + 24, zc, f, true)) {
        carveBox(level, r.ox + 23, d0, zc - 1, r.ox + 24, d1, zc + 1, cx, cz)
        portas++
      }
      // norte: parede em z = oz
      xc = r.ox + k * CELLP + 6
      if (edgeIsOpen(xc, r.oz, f, false)) {
        carveBox(level, xc - 1, d0, r.oz, xc + 1, d1, r.oz, cx, cz)
        portas++
      }
      // sul: parede do labirinto em z = oz + 24, sala tem parede em oz + 23
      xc = r.ox + k * CELLP + 6
      if (edgeIsOpen(xc, r.oz + 24, f, false)) {
        carveBox(level, xc - 1, d0, r.oz + 23, xc + 1, d1, r.oz + 24, cx, cz)
        portas++
      }
    }
    // sala cercada por paredes dos 4 lados: abre uma porta de servico no oeste
    // (so ACRESCENTA passagem, nunca tira)
    if (portas === 0) {
      zc = r.oz + 6
      carveBox(level, r.ox, d0, zc - 1, r.ox, d1, zc + 1, cx, cz)
    }
  }

  // transforma o bau da sala em bau de LOOT (loot table do datapack).
  // 1.21.1: setLootTable(ResourceKey) e setLootTableSeed(long) sao separados.
  function attachLoot(level, x, y, z, tableId) {
    try {
      var be = level.getBlockEntity(new BP(x, y, z))
      if (!be || !be.setLootTable) return false
      if (!DMZ.rkLoot) {
        DMZ.rkLoot = Java.loadClass('net.minecraft.resources.ResourceKey')
        DMZ.regs = Java.loadClass('net.minecraft.core.registries.Registries')
      }
      be.setLootTable(DMZ.rkLoot.create(DMZ.regs.LOOT_TABLE, RL.parse(tableId)))
      be.setLootTableSeed(((x * 341873128712 + z * 132897987541 + y * 42317861) | 0))
      return true
    } catch (e) {
      console.error('[DreamMaze] loot table falhou em ' + x + ',' + y + ',' + z + ': ' + e)
      return false
    }
  }

  // ---- lampadas do andar claro (indice 2) ---------------------------------
  // Bloco proprio `dreammaze:lamp_on` (lightLevel 15) preso no teto do corredor.
  // O evento de terror troca por `dreammaze:lamp_off` -> o andar apaga de verdade.
  var LAMP_FLOOR = 2
  var LAMP_STEP = 2
  var LAMP_STATE = null

  function buildLamps(level, cx, cz, f, bits) {
    if (f !== LAMP_FLOOR) return 0
    if (!LAMP_STATE) {
      try { LAMP_STATE = stateOfSpec('dreammaze:lamp_on') } catch (e) { LAMP_STATE = null }
    }
    if (!LAMP_STATE) return 0
    var bx = cx * 16
    var bz = cz * 16
    var y = f * FPITCH + PLATE + WALLH - 1
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var n = 0, lx, lz, x, z, c
    for (lz = 0; lz < 16; lz++) {
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        z = bz + lz
        if (mod(x, CELLP) !== 6 || mod(z, CELLP) !== 6) continue
        c = cellOf(x, z)
        if (mod(c[0], LAMP_STEP) !== 0 || mod(c[1], LAMP_STEP) !== 0) continue
        if (wallAt(mod(x, TILE), mod(z, TILE), bits, f, tx, tz)) continue
        level.setBlock(new BP(x, y, z), LAMP_STATE, 2)
        n++
      }
    }
    return n
  }

  // ---- quadros do museu ---------------------------------------------------
  // Pintura no Minecraft e ENTIDADE, nao bloco: o .schem do WorldEdit veio sem
  // a lista `Entities`, entao os quadros nao atravessaram o export. Aqui eles
  // sao recolocados na parede interna, 1x1, variante sorteada pela posicao.
  var PAINT_VARIANTS = ['aztec', 'aztec2', 'bomb', 'plant', 'wasteland', 'wanderer', 'kebab']

  function isAirAt(level, x, y, z) {
    try {
      var st = level.getBlockState(new BP(x, y, z))
      return st == null || st.isAir()
    } catch (e) { return false }
  }

  function paintMuseum(level, r, cx, cz, f) {
    if (r.id !== 'museu') return 0
    var y0 = f * FPITCH + 1
    var bx = cx * 16
    var bz = cz * 16
    var srv = null
    try { srv = level.getServer() } catch (e) { }
    if (!srv) return 0
    var n = 0
    var k, t, dy, x, z, wx, wz, face
    for (k = 0; k < 4; k++) {
      for (t = 3; t <= 20; t += 3) {
        for (dy = 2; dy <= 3; dy++) {
          if (k === 0) { x = r.ox + 1; z = r.oz + t; face = 3; wx = x - 1; wz = z }
          else if (k === 1) { x = r.ox + 22; z = r.oz + t; face = 1; wx = x + 1; wz = z }
          else if (k === 2) { x = r.ox + t; z = r.oz + 1; face = 0; wx = x; wz = z - 1 }
          else { x = r.ox + t; z = r.oz + 22; face = 2; wx = x; wz = z + 1 }
          if (x < bx || x > bx + 15 || z < bz || z > bz + 15) continue
          var y = y0 + dy
          if (!isAirAt(level, x, y, z)) continue          // tem movel/parede na frente
          if (isAirAt(level, wx, y, wz)) continue          // precisa de parede atras
          var v = PAINT_VARIANTS[hash3(x, y, z, 0x9A17) % PAINT_VARIANTS.length]
          // NAO summona aqui: durante a geracao do chunk a entidade se perde e,
          // sem `execute in`, o comando cai no overworld. Enfileira e o tick cria.
          DMZ.paintQ.push([x, y, z, v, face])
          n++
        }
      }
    }
    return n
  }

  // carvalhos esporadicos no andar da caverna. Nao entram em MATS, entao o
  // jogador quebra normalmente (a protecao e por material/posicao de parede).
  var OAK_LOG = stateOf('minecraft:oak_log')
  var OAK_LEAVES = stateOf('minecraft:oak_leaves')

  function buildTrees(level, cx, cz, f) {
    if (f !== TREE_FLOOR) return 0
    if (!OAK_LOG || !OAK_LEAVES) return 0
    var bx = cx * 16
    var bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var bits = effBits(tx, tz, f)
    var y0 = f * FPITCH + PLATE
    var n = 0
    var lx, lz, x, z, ax, az
    for (lz = 3; lz <= 12; lz++) {
      for (lx = 3; lx <= 12; lx++) {
        x = bx + lx
        z = bz + lz
        ax = mod(x, CELLP)
        az = mod(z, CELLP)
        if (ax !== 6 || az !== 6) continue                 // miolo da celula
        if (wallAt(x, z, bits, f, tx, tz)) continue
        if (isStairCore(x, z, f, tx, tz)) continue
        if (isStairCore(x, z, f - 1, tx, tz)) continue
        var h = hash3(x, 3, z, 0x7EEE)
        if (h % 5 !== 0) continue
        var altura = 4 + ((h >>> 8) % 3)
        var yy, lxx, lzz, r
        for (yy = 0; yy < altura; yy++) {
          level.setBlock(new BP(x, y0 + yy, z), OAK_LOG, 2)
        }
        for (yy = altura - 2; yy <= altura; yy++) {
          r = (yy === altura) ? 0 : 1
          for (lxx = -r; lxx <= r; lxx++) {
            for (lzz = -r; lzz <= r; lzz++) {
              if (r === 1 && lxx === 0 && lzz === 0) continue   // tronco
              var px = x + lxx
              var pz = z + lzz
              if (wallAt(px, pz, bits, f, tx, tz)) continue
              level.setBlock(new BP(px, y0 + yy, pz), OAK_LEAVES, 2)
            }
          }
        }
        n++
      }
    }
    return n
  }

  // ---- bau de loot nos becos sem saida, um tema por andar -----------------
  var CHEST_TABLE = {
    0: 'dreammaze:chests/andar1',
    1: 'dreammaze:chests/andar2',
    2: 'dreammaze:chests/andar3',
    3: 'dreammaze:chests/andar4',
    5: 'dreammaze:chests/andar6'
  }
  var CHEST_STATE = null

  function buildChests(level, cx, cz, f, bits) {
    var tab = CHEST_TABLE[f]
    if (!tab) return 0
    if (!CHEST_STATE) CHEST_STATE = stateOf('minecraft:chest')
    if (!CHEST_STATE) return 0
    var bx = cx * 16
    var bz = cz * 16
    var y0 = f * FPITCH + PLATE
    var n = 0
    var lx, lz, x, z
    for (lz = 0; lz < 16; lz++) {
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        z = bz + lz
        if (mod(x, CELLP) !== 6 || mod(z, CELLP) !== 6) continue     // miolo da celula
        var c = cellOf(x, z)
        var dg = degreeOf(bits, c[0], c[1])
        var h = hash3(x, 5, z, 0xC4E5)
        // so beco sem saida, e so metade deles: bau tem que ser achado, nao tropeco
        if (dg !== 1) continue
        if (h % 2 !== 0) continue
        if (isStairCore(x, z, f, Math.floor(cx / TILE_CHUNKS), Math.floor(cz / TILE_CHUNKS))) continue
        level.setBlock(new BP(x, y0, z), CHEST_STATE, 2)
        attachLoot(level, x, y0, z, tab)
        n++
      }
    }
    return n
  }

  function markBuilt(key) {
    if (DMZ.builtCount > 60000) { DMZ.built = {}; DMZ.builtCount = 0 }
    DMZ.built[key] = 1
    DMZ.builtCount++
  }

  // sonda: o andar f deste chunk ja foi construido?
  function alreadyBuilt(level, cx, cz, f) {
    if (f === -1) {
      // esgoto: ja existe se o piso em SEWAGE_Y0 nao for ar
      try {
        var sp = new BP(cx * 16 + 5, SEWAGE_Y0, cz * 16 + 5)
        return !level.getBlockState(sp).isAir()
      } catch (e) {
        return false
      }
    }
    if (f < 0 || f >= FLOORS) return true
    var bx = cx * 16
    var bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var bits = effBits(tx, tz, f)
    var y = f * FPITCH + PLATE
    for (var lz = 0; lz < 16; lz++) {
      for (var lx = 0; lx < 16; lx++) {
        var x = bx + lx
        var z = bz + lz
        if (!wallAt(x, z, bits, f, tx, tz)) continue
        var st = level.getBlockState(new BP(x, y, z))
        return st != null && !st.isAir()
      }
    }
    return true
  }

  // laje do andar f: 2 camadas, tudo da mistura de pedra. O furo da escada do
  // andar de baixo (f-1) e preservado, senao taparia a passagem.
  function buildPlate(level, cx, cz, f) {
    if (f < 0 || f >= FLOORS) return 0
    // cada laje era construida DUAS vezes (como chao do andar f e como teto do
    // f-1). Ela e' 1/3 de todo o custo de um chunk-andar, entao marca.
    var pk = cx + ',' + cz + ',' + f
    if (DMZ.plates[pk]) return 0
    DMZ.plates[pk] = 1
    var bx = cx * 16
    var bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var y0 = f * FPITCH
    var n = 0
    for (var lz = 0; lz < 16; lz++) {
      var z = bz + lz
      for (var lx = 0; lx < 16; lx++) {
        var x = bx + lx
        if (stairHoleAt(x, z, f - 1, tx, tz)) continue
        for (var y = y0; y < y0 + PLATE; y++) {
          // Dois blocos entre andares, cada um do dono certo:
          //   camada de baixo  = TETO do andar de baixo  -> material de f-1
          //   camada de cima   = CHAO do andar f        -> material de f
          // Antes as duas camadas usavam o material de f, entao o teto do
          // andar 1 aparecia de bookshelf (material do andar 2).
          var mat = (y === y0) ? (f - 1) : f
          level.setBlock(new BP(x, y, z), brickFor(x, y, z, mat), 2)
        }
        n++
      }
    }
    return n
  }

  // constroi as paredes de UM andar de UM chunk (+ as escadas daquele andar)
  function buildFloor(level, cx, cz, f) {
    // f = -1 e' o esgoto (abaixo do Y:0). Ele nao e' um andar do labirinto, mas
    // passa pela mesma fila: sem isso o esgoto nunca era construido.
    if (f === -1) return buildSewage(level, cx, cz)
    if (f < 0 || f >= FLOORS) return 0
    var bx = cx * 16
    var bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var bits = effBits(tx, tz, f)
    var y0 = f * FPITCH + PLATE
    var y1 = y0 + WALLH
    var n = 0
    var rooms = roomsNear(bx + 8, bz + 8, f)
    // chao deste andar + teto (= chao do andar de cima), com a mistura de pedra.
    // O teto do ultimo andar e a barreira (y = FLOORS*FPITCH) e nao pode ser tocado.
    buildPlate(level, cx, cz, f)
    if (f + 1 < FLOORS) buildPlate(level, cx, cz, f + 1)
    for (var lz = 0; lz < 16; lz++) {
      var z = bz + lz
      for (var lx = 0; lx < 16; lx++) {
        var x = bx + lx
        if (!wallAt(x, z, bits, f, tx, tz)) continue
        if (rooms.length && inRoom(rooms, x, z)) continue   // a sala tem parede propria
        for (var y = y0; y < y1; y++) {
          level.setBlock(new BP(x, y, z), brickFor(x, y, z, f), 2)
        }
        n++
      }
    }
    // salas (museu no andar 2, biblioteca no 3)
    var rq
    for (rq = 0; rq < rooms.length; rq++) {
      var rr = rooms[rq]
      if (rr.ox + rr.w <= bx || rr.ox > bx + 15) continue
      if (rr.oz + rr.l <= bz || rr.oz > bz + 15) continue
      pasteRoom(level, rr, cx, cz, f)
      try { paintMuseum(level, rr, cx, cz, f) } catch (ep2) { }
      DMZ.roomsPlaced[rr.id + '@' + rr.ox + ',' + rr.oz + ',' + f] = 1
    }
    buildStairs(level, tx, tz, f, bx, bz)
    buildTrees(level, cx, cz, f)
    if (f !== NARROW_FLOOR) buildChests(level, cx, cz, f, bits)
    buildLamps(level, cx, cz, f, bits)
    return n
  }

  // poco em caracol: 44 lajes (0,5 cada = 22 blocos = um andar), coluna central
  // macica e furo de 3x3 (menos o centro) na laje do andar de cima
  function buildStairs(level, tx, tz, f, bx, bz) {
    var sc = stairCells(tx, tz, f)
    if (!sc.length) return
    var y0 = f * FPITCH + PLATE
    var top = (f + 1) * FPITCH
    for (var s = 0; s < sc.length; s++) {
      var ox = tx * TILE + sc[s][0] * CELLP + 1
      var oz = tz * TILE + sc[s][1] * CELLP + 1
      if (ox + 2 < bx || ox > bx + 15 || oz + 2 < bz || oz > bz + 15) continue
      var rsc = roomsNear(ox + 1, oz + 1, f)
      if (rsc.length && inRoom(rsc, ox + 1, oz + 1)) continue
      if (f < FLOORS - 1) {
        for (var dy = 0; dy < PLATE; dy++) {
          for (var r = 0; r < 8; r++) {
            level.setBlock(new BP(ox + RINGX[r], top + dy, oz + RINGZ[r]), AIR, 2)
          }
        }
      }
      for (var n = 0; n < 44; n++) {
        var p = n % 8
        level.setBlock(new BP(ox + RINGX[p], y0 + (n >> 1), oz + RINGZ[p]), SLAB, 2)
      }
      for (var cy = y0; cy <= top + 1; cy++) {
        level.setBlock(new BP(ox + 1, cy, oz + 1), BRICKS[0], 2)
      }
    }
  }

  // usado pelas ferramentas de verificacao: constroi o chunk inteiro
  // ---- esgoto: andar unico abaixo do Y:0 ---------------------------------
  // Corredores largos, piso de tijolo/lama, canais de agua a cada SEWAGE_STEP
  // e pilares. Acesso: poco d'agua de 1x1 no centro do tile, que atravessa a
  // laje do andar 1 (o jogador desce nadando e volta subindo).
  function buildSewage(level, cx, cz) {
    var bx = cx * 16
    var bz = cz * 16
    var y = SEWAGE_Y0
    var n = 0, lx, lz, x, z, mat, canal
    for (lx = 0; lx < 16; lx++) {
      for (lz = 0; lz < 16; lz++) {
        x = bx + lx
        z = bz + lz
        mat = SEW_FLOOR[hash3(x, 7, z, 0x5E1) % SEW_FLOOR.length]
        level.setBlock(new BP(x, y, z), mat, 2)
        level.setBlock(new BP(x, y + 1, z), mat, 2)
        level.setBlock(new BP(x, SEWAGE_TOP, z), SEW_CEIL, 2)
        // canal de agua: faixa de 3 blocos a cada SEWAGE_STEP
        canal = (mod(x, SEWAGE_STEP) >= 4 && mod(x, SEWAGE_STEP) <= 6) ||
                (mod(z, SEWAGE_STEP) >= 4 && mod(z, SEWAGE_STEP) <= 6)
        if (canal) level.setBlock(new BP(x, y + 2, z), SEW_WATER, 2)
        else level.setBlock(new BP(x, y + 2, z), AIR, 2)
        // pilares nos cantos da grade
        if (mod(x, SEWAGE_STEP) === 0 && mod(z, SEWAGE_STEP) === 0) {
          for (var py = y; py <= SEWAGE_TOP; py++) level.setBlock(new BP(x, py, z), SEW_PILLAR, 2)
          if (hash3(x, 9, z, 0x5E2) % 3 === 0) level.setBlock(new BP(x, y + 8, z), SEW_LIGHT, 2)
        }
        n++
      }
    }
    // poco de acesso no centro do tile
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var wx = tx * TILE + 192
    var wz = tz * TILE + 192
    if (wx >= bx && wx <= bx + 15 && wz >= bz && wz <= bz + 15) {
      for (var wy = y + 2; wy <= PLATE; wy++) {
        level.setBlock(new BP(wx, wy, wz), SEW_WATER, 2)
      }
    }
    return n
  }

  function buildChunk(level, cx, cz) {
    var total = 0
    for (var f = 0; f < FLOORS; f++) total += buildFloor(level, cx, cz, f)
    total += buildSewage(level, cx, cz)      // por ultimo: fura a laje do andar 1
    return total
  }

  // --------------------------------------------------- evento de paredes ----
  function edgeOpen(bits, axis, i, j) {
    return (bits[j * CELLS + i] & (axis === 'W' ? 1 : 2)) !== 0
  }

  function setEdge(bits, axis, i, j, open) {
    var idx = j * CELLS + i
    var bit = axis === 'W' ? 1 : 2
    bits[idx] = open ? (bits[idx] | bit) : (bits[idx] & ~bit)
  }

  // conectividade do tile inteiro (com wrap = emenda). Invariante de TODA
  // alteracao: nunca isolar uma area do labirinto.
  function tileConnected(bits) {
    var n = CELLS * CELLS
    var seen = new Array(n)
    var stack = new Array(n)
    var k
    for (k = 0; k < n; k++) seen[k] = 0
    var sp = 0
    stack[sp++] = 0
    seen[0] = 1
    var count = 1
    while (sp > 0) {
      var cur = stack[--sp]
      var i = cur % CELLS
      var j = (cur / CELLS) | 0
      var w = j * CELLS + ((i + CELLS - 1) % CELLS)
      if ((bits[j * CELLS + i] & 1) && !seen[w]) { seen[w] = 1; stack[sp++] = w; count++ }
      var e = j * CELLS + ((i + 1) % CELLS)
      if ((bits[e] & 1) && !seen[e]) { seen[e] = 1; stack[sp++] = e; count++ }
      var nr = ((j + CELLS - 1) % CELLS) * CELLS + i
      if ((bits[j * CELLS + i] & 2) && !seen[nr]) { seen[nr] = 1; stack[sp++] = nr; count++ }
      var sr = ((j + 1) % CELLS) * CELLS + i
      if ((bits[sr] & 2) && !seen[sr]) { seen[sr] = 1; stack[sp++] = sr; count++ }
    }
    return count === n
  }

  function carveOrFill(level, tx, tz, f, axis, i, j, solid) {
    var y0 = f * FPITCH + PLATE
    var y1 = y0 + WALLH
    var x, z, y
    if (axis === 'W') {
      x = tx * TILE + i * CELLP
      var z0 = tz * TILE + j * CELLP + 1
      for (z = z0; z < z0 + CELLP - 1; z++) {
        for (y = y0; y < y1; y++) {
          level.setBlock(new BP(x, y, z), solid ? brickFor(x, y, z, f) : AIR, 2)
        }
      }
    } else {
      z = tz * TILE + j * CELLP
      var x0 = tx * TILE + i * CELLP + 1
      for (x = x0; x < x0 + CELLP - 1; x++) {
        for (y = y0; y < y1; y++) {
          level.setBlock(new BP(x, y, z), solid ? brickFor(x, y, z, f) : AIR, 2)
        }
      }
    }
  }

  // pinta UMA camada horizontal da parede (y = camada absoluta)
  function paintWallLayer(level, tx, tz, axis, i, j, y, solid, f) {
    var x, z
    if (axis === 'W') {
      x = tx * TILE + i * CELLP
      var z0 = tz * TILE + j * CELLP + 1
      for (z = z0; z < z0 + CELLP - 1; z++) {
        level.setBlock(new BP(x, y, z), solid ? brickFor(x, y, z, f) : AIR, 2)
      }
    } else {
      z = tz * TILE + j * CELLP
      var x0 = tx * TILE + i * CELLP + 1
      for (x = x0; x < x0 + CELLP - 1; x++) {
        level.setBlock(new BP(x, y, z), solid ? brickFor(x, y, z, f) : AIR, 2)
      }
    }
  }

  // parede que sobe (fechando) ou afunda (abrindo) camada por camada
  function queueWallAnim(level, tx, tz, f, axis, i, j, solid) {
    var k, l
    for (k = 0; k < DMZ.anims.length; k++) {
      l = DMZ.anims[k]
      if (l.tx === tx && l.tz === tz && l.f === f && l.axis === axis && l.i === i && l.j === j) {
        l.solid = solid
        l.step = 0
        return
      }
    }
    if (DMZ.anims.length > 64) DMZ.anims.shift()
    DMZ.anims.push({ lvl: level, tx: tx, tz: tz, f: f, axis: axis, i: i, j: j, solid: solid, step: 0, wait: 0 })
  }

  // avanca as animacoes; roda TODO tick, mesmo com as paredes desligadas
  // pinturas do museu: cria no tick, com a dimensao explicita e o chunk carregado
  function drainPaintings(server) {
    if (!DMZ.paintQ || !DMZ.paintQ.length) return 0
    var n = 0
    var q
    while (DMZ.paintQ.length && n < 8) {
      q = DMZ.paintQ.shift()
      try {
        server.runCommandSilent('execute in ' + DIM_ID + ' positioned ' + (q[0] + 0.5) + ' ' + q[1] + ' ' + (q[2] + 0.5) +
          ' run summon minecraft:painting ~ ~ ~ {variant:"minecraft:' + q[3] + '",facing:' + q[4] + 'b}')
      } catch (e) { DMZ.stats.err++ }
      n++
    }
    return n
  }

  function stepAnims() {
    if (!DMZ.anims.length) return
    var keep = []
    var a, an, layer, y, k
    for (a = 0; a < DMZ.anims.length; a++) {
      an = DMZ.anims[a]
      an.wait = (an.wait | 0) + 1
      if (an.wait < ANIM_LAYER_EVERY) { keep.push(an); continue }
      an.wait = 0
      // fechando: DESCE DO TETO (camada de cima pra baixo); abrindo: sobe do chao
      layer = an.solid ? (WALLH - 1 - an.step) : an.step
      y = an.f * FPITCH + PLATE + layer
      paintWallLayer(an.lvl, an.tx, an.tz, an.axis, an.i, an.j, y, an.solid, an.f)
      an.step++
      if (an.step < WALLH) {
        keep.push(an)
      } else {
        try {
          an.lvl.playSound(null, an.tx * TILE + an.i * CELLP, y, an.tz * TILE + an.j * CELLP,
            an.solid ? 'minecraft:block.stone.place' : 'minecraft:block.stone.break',
            'blocks', 1.0, an.solid ? 0.7 : 1.2)
        } catch (es) { }
      }
    }
    DMZ.anims = keep
  }

  // aplica um estado de aresta: open=true abre, open=false fecha
  function flipEdge(server, level, player, tx, tz, pf, axis, i, j, open) {
    var bits = effBits(tx, tz, pf)
    var test = bits.slice(0)
    setEdge(test, axis, i, j, open)
    if (!tileConnected(test)) return false        // nunca isola area
    setEdge(bits, axis, i, j, open)
    queueWallAnim(level, tx, tz, pf, axis, i, j, !open)
    DMZ.mods[modKey(tx, tz, pf, axis, i, j)] = open ? 1 : 0
    DMZ.dirty = true
    DMZ.eff[tx + '|' + tz + '|' + pf] = null
    effects(server, player, Math.floor(player.x), player.y, Math.floor(player.z), open)
    return true
  }

  function shiftOneWall(server, level, player, forcar) {
    var px = Math.floor(player.x)
    var pz = Math.floor(player.z)
    var pf = Math.floor((player.y - PLATE) / FPITCH)
    if (pf < 0 || pf >= FLOORS) return false
    if (pf === NARROW_FLOOR) return false        // andar 5 (spruce): paredes fixas
    var tx = Math.floor(px / TILE)
    var tz = Math.floor(pz / TILE)
    var c = cellOf(px, pz)
    var pci = c[0]
    var pcj = c[1]

    var bits = effBits(tx, tz, pf)
    var R = SHIFT_MAX_DIST
    for (var attempt = 0; attempt < 10; attempt++) {
      var i = mod(pci + ((Math.random() * (2 * R + 1)) | 0) - R, CELLS)
      var j = mod(pcj + ((Math.random() * (2 * R + 1)) | 0) - R, CELLS)
      var axis = Math.random() < 0.5 ? 'W' : 'N'
      // parede que atravessa sala nunca mexe: fecharia o museu/biblioteca por dentro
      var wx = tx * TILE + i * CELLP
      var wz = tz * TILE + j * CELLP
      var rs = roomsNear(wx, wz, pf)
      if (rs.length) {
        var meio = 6
        if (axis === 'W' && (inRoom(rs, wx, wz + meio) || inRoom(rs, wx, wz + CELLP - 1))) continue
        if (axis === 'N' && (inRoom(rs, wx + meio, wz) || inRoom(rs, wx + CELLP - 1, wz))) continue
      }
      var isSeam = (axis === 'W' && i === 0) || (axis === 'N' && j === 0)
      var open = !edgeOpen(bits, axis, i, j)
      if (forcar === 'close' && open) continue         // so fecha o que esta aberto
      if (forcar === 'open' && !open) continue         // so abre o que esta fechado
      if (isSeam && !open) continue                    // emenda nunca fecha
      if (!flipEdge(server, level, player, tx, tz, pf, axis, i, j, open)) continue
      return [tx, tz, pf, axis, i, j]
    }
    return false
  }

  function effects(server, player, x, y, z, opening) {
    var snd = opening ? 'minecraft:block.stone.break' : 'minecraft:block.stone.place'
    var prt = opening ? 'minecraft:poof' : 'minecraft:large_smoke'
    try {
      server.runCommandSilent('execute in ' + DIM_ID + ' positioned ' + x + ' ' + y + ' ' + z +
        ' run playsound ' + snd + ' block @a[distance=..44] ~ ~ ~ 1.5 0.55')
      server.runCommandSilent('execute in ' + DIM_ID + ' positioned ' + x + ' ' + y + ' ' + z +
        ' run particle ' + prt + ' ~ ~ ~ 4 3 4 0.02 45 force')
    } catch (e) { }
    try {
      player.displayClientMessage(Text.literal(opening ? 'A parede se abre...' : 'A parede se fecha...'), true)
    } catch (e) { }
  }

  // ------------------------------------------------------------- regras -----
  var CEIL_Y = FLOORS * FPITCH            // 220 = barreira invisivel
  // TUDO que o gerador (ou a sala colada) escreve. Antes essa lista era so das
  // 4 pedras: assim que um andar virou bookshelf/quartz e as salas entraram,
  // esses blocos passaram a NAO ser reconhecidos como estrutura -> quebraveis.
  var MATS = {}
  var mi
  for (mi = 0; mi < WALL_MIX.length; mi++) MATS[WALL_MIX[mi].id] = 1
  for (var fmk2 in FLOOR_MIX) {
    for (mi = 0; mi < FLOOR_MIX[fmk2].length; mi++) MATS[FLOOR_MIX[fmk2][mi].id] = 1
  }
  MATS['minecraft:stone_brick_slab'] = 1
  MATS['minecraft:barrier'] = 1
  MATS['minecraft:ladder'] = 1
  for (var rmi = 0; rmi < ROOMS_DEF.length; rmi++) {
    var rpal = ROOMS_DEF[rmi].palette
    for (mi = 0; mi < rpal.length; mi++) {
      var rid = String(rpal[mi]).split('[')[0]
      if (rid !== 'minecraft:air') MATS[rid] = 1
    }
  }

  function blockIdOf(state) {
    try { return String(REG.BLOCK.getKey(state.getBlock())) } catch (e) { return '' }
  }

  // a posicao faz parte da ESTRUTURA do labirinto? (laje, parede, poco, barreira)
  // fora dessas posicoes o jogador constroi e quebra o que quiser.
  function isStructurePos(x, y, z) {
    if (y < SEWAGE_Y0 || y > CEIL_Y) return false
    if (y < 0) {
      // esgoto: piso (-22/-21), teto (-1) e pilares a cada SEWAGE_STEP
      if (y <= SEWAGE_Y0 + 1 || y === SEWAGE_TOP) return true
      return mod(x, SEWAGE_STEP) === 0 && mod(z, SEWAGE_STEP) === 0
    }
    if (y >= CEIL_Y) return true                        // barreira invisivel
    if ((y % FPITCH) < PLATE) return true               // laje (piso/teto)
    var f = Math.floor((y - PLATE) / FPITCH)
    if (f < 0 || f >= FLOORS) return false
    var tx = Math.floor(x / TILE)
    var tz = Math.floor(z / TILE)
    if (wallAt(x, z, effBits(tx, tz, f), f, tx, tz)) return true
    if (isStairCore(x, z, f, tx, tz)) return true
    if (isStairCore(x, z, f - 1, tx, tz)) return true   // poco que vem de baixo
    return false
  }

  function posKey(pos) {
    return pos.x + ',' + pos.y + ',' + pos.z
  }

  // bloco que o jogador colocou: pode quebrar de novo (fila com poda)
  // fogo e lava: nada disso sobrevive dentro do labirinto (o guardiao apaga)
  var FIRE_IDS = {
    'minecraft:fire': 1, 'minecraft:soul_fire': 1,
    'minecraft:lava': 1, 'minecraft:flowing_lava': 1
  }
  var NO_FIRE_ITEMS = {
    'minecraft:flint_and_steel': 1, 'minecraft:fire_charge': 1,
    'minecraft:lava_bucket': 1
  }

  function itemIdOf(stack) {
    try { return String(REG.ITEM.getKey(stack.getItem())) } catch (e) { return '' }
  }

  // acendendor barrado na dimensao (isqueiro, carga de fogo, balde de lava)
  function onRightClickBlock(event) {
    try {
      var lvl = event.getLevel()
      if (String(lvl.dimension).indexOf('dreammaze') < 0) return
      var st = event.getItemStack()
      if (!st || st.isEmpty()) return
      if (!NO_FIRE_ITEMS[itemIdOf(st)]) return
      event.setCanceled(true)
      var pl = event.getEntity()
      if (pl) pl.displayClientMessage(Text.literal('Fogo e lava sao proibidos no labirinto'), true)
    } catch (e) { }
  }

  // rede de seguranca: apaga qualquer fogo que apareca perto de jogador
  function guardFire(server) {
    var players = server.getPlayerList().getPlayers()
    var i, x, y, z, st
    for (i = 0; i < players.size(); i++) {
      var pl = players.get(i)
      if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
      var lvl = pl.level
      var f = Math.floor((pl.y - PLATE) / FPITCH)
      if (f < 0) f = 0
      if (f >= FLOORS) f = FLOORS - 1
      var px = Math.floor(pl.x)
      var pz = Math.floor(pl.z)
      var y0 = f * FPITCH + PLATE
      var y1 = y0 + WALLH
      var n = 0
      for (x = px - 10; x <= px + 10; x++) {
        for (z = pz - 10; z <= pz + 10; z++) {
          for (y = y0; y <= y1; y++) {
            st = lvl.getBlockState(new BP(x, y, z))
            if (st == null) continue
            if (st.isAir && st.isAir()) continue
            if (FIRE_IDS[blockIdOf(st)]) {
              lvl.setBlock(new BP(x, y, z), AIR, 2)
              n++
            }
          }
        }
      }
      if (n > 0) DMZ.fireKilled = (DMZ.fireKilled | 0) + n
    }
  }

  function onBlockPlace(event) {
    try {
      var lvl = event.getLevel()
      if (String(lvl.dimension).indexOf('dreammaze') < 0) return
      // fogo colocado por dispenser / balde tambem barra
      try {
        var posto = blockIdOf(event.getPlacedBlock())
        if (FIRE_IDS[posto]) { event.setCanceled(true); return }
      } catch (ef) { }
      var k = posKey(event.getPos())
      DMZ.placed[k] = Date.now()
      DMZ.placedN = (DMZ.placedN | 0) + 1
      if (DMZ.placedN > 15000) {
        var corte = Date.now() - 1800000
        var novo = {}
        var q = 0
        for (var pk in DMZ.placed) {
          if (DMZ.placed[pk] >= corte) { novo[pk] = DMZ.placed[pk]; q++ }
        }
        DMZ.placed = novo
        DMZ.placedN = q
      }
    } catch (e) { }
  }

  // tentou quebrar a estrutura? o labirinto cospe o jogador a ~50 blocos dali
  function punirQuebra(pl, pos) {
    var now = Date.now()
    var nm = 'x'
    try { nm = String(pl.name) } catch (e) { }
    if (!DMZ.punT) DMZ.punT = {}
    if (now - (DMZ.punT[nm] || 0) < 4000) return false
    var lvl = null
    try { lvl = pl.level } catch (e) { return false }
    if (!lvl) return false
    var f = Math.floor((pl.y - PLATE) / FPITCH)
    if (f < 0) f = 0
    if (f >= FLOORS) f = FLOORS - 1
    var y = f * FPITCH + PLATE
    var i, ang, d, x, z
    for (i = 0; i < 48; i++) {
      ang = Math.random() * Math.PI * 2
      d = 44 + Math.random() * 12
      x = Math.round(pos.x + Math.cos(ang) * d)
      z = Math.round(pos.z + Math.sin(ang) * d)
      if (!isAirAt(lvl, x, y, z)) continue
      if (!isAirAt(lvl, x, y + 1, z)) continue
      if (isAirAt(lvl, x, y - 1, z)) continue
      DMZ.punT[nm] = now
      try { pl.teleportTo(x + 0.5, y, z + 0.5) } catch (e2) { return false }
      try { lvl.playSound(null, x + 0.5, y, z + 0.5, 'minecraft:entity.enderman.teleport', 'hostile', 1.0, 0.6) } catch (e3) { }
      try { pl.displayClientMessage(Text.literal('A estrutura rejeitou voce'), true) } catch (e4) { }
      DMZ.stats.pun = (DMZ.stats.pun | 0) + 1
      return true
    }
    return false
  }

  function onBlockBreak(event) {
    try {
      var lvl = event.getLevel()
      if (String(lvl.dimension).indexOf('dreammaze') < 0) return
      var pos = event.getPos()
      var pl = event.getPlayer()
      // OP quebra o que quiser
      if (pl) { try { if (isOp(pl)) return } catch (eo) { } }
      // bloco posto pelo jogador: libera (e esquece)
      var k = posKey(pos)
      if (DMZ.placed[k]) { delete DMZ.placed[k]; return }
      var id = blockIdOf(event.getState())
      // estrutura = material do gerador OU posicao do gerador/sala
      var estrutural = !!MATS[id]
      var incerto = false
      if (!estrutural) {
        try { estrutural = isStructurePos(pos.x, pos.y, pos.z) } catch (ep) { estrutural = true; incerto = true }
      }
      if (!estrutural) return
      event.setCanceled(true)
      if (pl && !incerto) {          // na duvida protege, mas nao pune
        try { punirQuebra(pl, pos) } catch (ep2) { }
        try {
          var now = Date.now()
          if (!DMZ.breakMsg[pl.name] || now - DMZ.breakMsg[pl.name] > 1500) {
            DMZ.breakMsg[pl.name] = now
            pl.displayClientMessage(Text.literal('A estrutura do labirinto nao pode ser quebrada'), true)
          }
        } catch (em) { }
      }
    } catch (e) { console.error('[DreamMaze] break: ' + e) }
  }

  function onExplosionStart(event) {
    try {
      if (String(event.getLevel().dimension).indexOf('dreammaze') >= 0) event.setCanceled(true)
    } catch (e) { }
  }

  var BLOCKED_SPAWNS = {
    NATURAL: 1, CHUNK_GENERATION: 1, STRUCTURE: 1, PATROL: 1, REINFORCEMENT: 1,
    JOCKEY: 1, EVENT: 1, TRIGGERED: 1, TRIAL_SPAWNER: 1
  }

  function onFinalizeSpawn(event) {
    try {
      if (String(event.getLevel().dimension).indexOf('dreammaze') < 0) return
      if (BLOCKED_SPAWNS[String(event.getSpawnType())]) event.setCanceled(true)
    } catch (e) { }
  }

  function guardFlight(player, inDim) {
    try {
      var ab = player.abilities
      if (!ab) return
      var free = isOp(player)
      if (inDim && free) {
        // passe livre: voo liberado dentro da dimensao
        delete DMZ.noFly[player.name]
        if (!ab.mayfly) {
          ab.mayfly = true
          player.onUpdateAbilities()
          DMZ.flyGiven[player.name] = 1
        }
        return
      }
      if (!inDim && free && DMZ.flyGiven[player.name]) {
        // saiu da dimensao: devolve o voo ao normal (criativo/espectador mantem)
        delete DMZ.flyGiven[player.name]
        if (!player.isCreative() && !player.isSpectator()) {
          ab.mayfly = false
          ab.flying = false
          player.onUpdateAbilities()
        }
        return
      }
      if (inDim) {
        if (ab.mayfly || ab.flying) {
          ab.mayfly = false
          ab.flying = false
          player.onUpdateAbilities()
          DMZ.noFly[player.name] = 1
        }
        return
      }
      if (DMZ.noFly[player.name]) {
        delete DMZ.noFly[player.name]
        if (player.isCreative() || player.isSpectator()) {
          ab.mayfly = true
          player.onUpdateAbilities()
        }
      }
    } catch (e) { }
  }

  // ------------------------------------------------------------- persist ----
  function saveMods(server) {
    if (!DMZ.dirty) return
    try {
      server.persistentData.putString('dreammaze.mods.v2', JSON.stringify(DMZ.mods))
      DMZ.dirty = false
    } catch (e) { console.error('[DreamMaze] save mods: ' + e) }
  }

  function loadMods(server) {
    DMZ.built = {}
    DMZ.plates = {}
    DMZ.eff = {}
    DMZ.effCount = 0
    DMZ.gen = {}
    DMZ.genN = 0
    DMZ.stairs = {}
    DMZ.stairN = 0
    // overlay do v1 usava indice de 0..19 (grade de 20); aplicar em 64x64 abriria
    // parede errada -> descarta tudo o que nao for do formato v2
    if (DMZ.modsVer !== 2) { DMZ.mods = {}; DMZ.modsVer = 2; DMZ.dirty = true }
    try {
      var raw = server.persistentData.getString('dreammaze.mods.v2')
      if (raw && raw.length > 2) DMZ.mods = JSON.parse(raw)
    } catch (e) { console.error('[DreamMaze] load mods: ' + e) }
    console.info('[DreamMaze] overlay carregado: ' + Object.keys(DMZ.mods).length + ' paredes alteradas')
  }

  // ----------------------------------------------------------------- fila ---
  function dreamLevel(server) {
    var it = server.getAllLevels().iterator()
    while (it.hasNext()) {
      var l = it.next()
      if (String(l.dimension).indexOf('dreammaze') >= 0) return l
    }
    return null
  }

  function enqueue(cx, cz, f) {
    if (f < -1 || f >= FLOORS) return false      // -1 = esgoto
    var key = cx + ',' + cz + ',' + f
    if (DMZ.built[key] || DMZ.queue[key]) return false
    if (DMZ.queueN > 6000) return false
    DMZ.queue[key] = [cx, cz, f, 0]
    DMZ.queueN++
    DMZ.stats.enq++
    return true
  }

  // SO enfileira (nunca toca no Level)
  function onChunkLoad(event) {
    DMZ.stats.ev++
    if (DMZ.stats.ev <= 3) console.info('[DreamMaze] ChunkEvent.Load #' + DMZ.stats.ev + ' em ' + String(event.getLevel().dimension))
    if (String(event.getLevel().dimension).indexOf('dreammaze') < 0) return
    var cp = event.getChunk().getPos()
    var server = event.getLevel().getServer()
    if (!server) return
    var players = server.getPlayerList().getPlayers()
    for (var p = 0; p < players.size(); p++) {
      var pl = players.get(p)
      if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
      var pf = Math.floor((pl.y - PLATE) / FPITCH)
      if (pf < -1) pf = -1
      if (pf >= FLOORS) pf = FLOORS - 1
      if (Math.abs(cp.x - (Math.floor(pl.x) >> 4)) > 14) continue
      if (Math.abs(cp.z - (Math.floor(pl.z) >> 4)) > 14) continue
      enqueue(cp.x, cp.z, pf)
      enqueue(cp.x, cp.z, pf - 1)
    }
  }

  // acompanha o jogador: enfileira o andar dele e o de baixo num raio fixo
  // O chunk-andar em que o jogador esta NAO pode esperar a fila: ele ja ve o
  // chunk (chao plano). Aqui ele e' construido na hora, no maximo 1 por tick.
  function buildUnderPlayers(server) {
    var lvl = dreamLevel(server)
    if (!lvl) return 0
    var players = server.getPlayerList().getPlayers()
    var feito = 0
    for (var p = 0; p < players.size() && feito < 2; p++) {
      var pl = players.get(p)
      if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
      var pf = Math.floor((pl.y - PLATE) / FPITCH)
      if (pf < -1) pf = -1
      if (pf >= FLOORS) pf = FLOORS - 1
      var ccx = Math.floor(pl.x) >> 4
      var ccz = Math.floor(pl.z) >> 4
      try {
        if (alreadyBuilt(lvl, ccx, ccz, pf)) continue
        lvl.getChunk(ccx, ccz)
        buildFloor(lvl, ccx, ccz, pf)
        markBuilt(ccx + ',' + ccz + ',' + pf)
        resendNear(lvl, ccx, ccz)
        DMZ.stats.urgent = (DMZ.stats.urgent | 0) + 1
        feito++
      } catch (e) { DMZ.stats.err++ }
    }
    return feito
  }

  function scanAround(server) {
    var lvl = dreamLevel(server)
    if (!lvl) return
    var src = null
    try { src = lvl.getChunkSource() } catch (e) { return }
    if (!src) return
    var players = server.getPlayerList().getPlayers()
    for (var p = 0; p < players.size(); p++) {
      var pl = players.get(p)
      if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
      var pf = Math.floor((pl.y - PLATE) / FPITCH)
      if (pf < -1) pf = -1
      if (pf >= FLOORS) pf = FLOORS - 1
      var ccx = Math.floor(pl.x) >> 4
      var ccz = Math.floor(pl.z) >> 4
      // anel a anel: o que esta embaixo do jogador entra na fila primeiro e o
      // resto vai chegando. O andar de baixo so nos aneis de perto.
      for (var rr = 0; rr <= SCAN_R; rr++) {
        for (var dx = -rr; dx <= rr; dx++) {
          for (var dz = -rr; dz <= rr; dz++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== rr) continue
            try { if (!src.hasChunk(ccx + dx, ccz + dz)) continue } catch (e2) { continue }
            enqueue(ccx + dx, ccz + dz, pf)
            if (rr <= 2 && pf - 1 >= 0) enqueue(ccx + dx, ccz + dz, pf - 1)
          }
        }
      }
    }
  }

  // Reenvia o chunk inteiro para quem esta a <=3 chunks. Sem isso, o cliente so
  // recebe as paredes pelo broadcast de secao do fim do tick; quando o servidor
  // engasga por segundos (mundo gerando com o jogador voando), o cliente fica com
  // o chunk antigo e o jogador bate em bloco que nao existe na tela ("invisivel").
  function resendNear(level, cx, cz) {
    if (!CHUNK_PKT) return 0
    var n = 0
    try {
      var players = level.getServer().getPlayerList().getPlayers()
      var chunk = null
      var pkt = null
      for (var i = 0; i < players.size(); i++) {
        var pl = players.get(i)
        if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
        var dx = (Math.floor(pl.x) >> 4) - cx
        var dz = (Math.floor(pl.z) >> 4) - cz
        if (dx * dx + dz * dz > 9) continue
        if (!chunk) {
          chunk = level.getChunk(cx, cz)
          var light = level.getLightEngine()
          pkt = new CHUNK_PKT(chunk, light, null, null)
        }
        pl.connection.send(pkt)
        n++
      }
      DMZ.stats.resend = (DMZ.stats.resend | 0) + n
    } catch (e) {
      DMZ.stats.resendErr = (DMZ.stats.resendErr | 0) + 1
      if (DMZ.stats.resendErr === 1) console.error('[DreamMaze] resend: ' + e)
    }
    return n
  }

  function drainQueue(server) {
    var lvl = null
    var t0 = Date.now()
    var done = 0
    for (var k in DMZ.queue) {
      if (done >= BUILD_MAX_PER_TICK || (Date.now() - t0) > BUILD_BUDGET_MS) break
      if (!lvl) lvl = dreamLevel(server)
      if (!lvl) return
      var e = DMZ.queue[k]
      var src = null
      try { src = lvl.getChunkSource() } catch (es) { DMZ.stats.err++; continue }
      if (!src || !src.hasChunk(e[0], e[1])) {
        e[3] = (e[3] | 0) + 1
        DMZ.stats.miss++
        if (e[3] > 60) { delete DMZ.queue[k]; DMZ.queueN-- }
        continue
      }
      delete DMZ.queue[k]
      DMZ.queueN--
      var tItem = Date.now()
      var key = e[0] + ',' + e[1] + ',' + e[2]
      try {
        if (!alreadyBuilt(lvl, e[0], e[1], e[2])) {
          buildFloor(lvl, e[0], e[1], e[2])
          DMZ.stats.built++
          resendNear(lvl, e[0], e[1])
        } else {
          DMZ.stats.skip++
        }
        markBuilt(key)
        DMZ.stats.msLast = (DMZ.stats.msLast | 0) + (Date.now() - tItem)
      } catch (err) {
        DMZ.stats.err++
        console.error('[DreamMaze] build ' + key + ': ' + err)
      }
      done++
    }
    DMZ.lastBuild = done
  }

  // ------------------------------------------------------------- comandos ---
  function msg(ctx, s) {
    try {
      var p = ctx.source.player
      if (p) p.tell(Text.literal(s))
      else ctx.source.sendSuccess(function () { return Text.literal(s) }, false)
    } catch (e) { }
  }

  function enter(ctx, floorArg) {
    var player = ctx.source.player
    if (!player) { ctx.source.sendFailure(Text.literal('Somente jogador')); return 0 }
    var server = player.level.getServer()
    var f = Math.max(0, Math.min(FLOORS - 1, (floorArg | 0) - 1))
    try {
      if (String(player.level.dimension).indexOf('dreammaze') < 0) {
        player.persistentData.putString('dreammaze.back', player.x + '|' + player.y + '|' + player.z)
      }
    } catch (e) { }
    var y = f * FPITCH + PLATE
    // Constroi 3x3 chunks ao redor da entrada ANTES do tp. Com o mundo zerado
    // (ou chuva de chunks novos) o jogador cairia no vazio enquanto a fila anda.
    var ecx = 215 >> 4
    var ecz = 215 >> 4
    try {
      var lvl0 = dreamLevel(server)
      if (lvl0) {
        var bdx, bdz, bcx, bcz, bkey
        for (bdx = -1; bdx <= 1; bdx++) {
          for (bdz = -1; bdz <= 1; bdz++) {
            bcx = ecx + bdx
            bcz = ecz + bdz
            try { lvl0.getChunk(bcx, bcz) } catch (ec) { }
            bkey = bcx + ',' + bcz + ',' + f
            if (!alreadyBuilt(lvl0, bcx, bcz, f)) { buildFloor(lvl0, bcx, bcz, f); markBuilt(bkey) }
            if (f - 1 >= -1) {
              bkey = bcx + ',' + bcz + ',' + (f - 1)
              if (!alreadyBuilt(lvl0, bcx, bcz, f - 1)) { buildFloor(lvl0, bcx, bcz, f - 1); markBuilt(bkey) }
            }
          }
        }
      }
    } catch (e) { }
    server.runCommandSilent('execute in ' + DIM_ID + ' run tp ' + player.name + ' 215.5 ' + y + ' 215.5')
    // enfileira 3x3 chunks ao redor da entrada SEM filtrar por hasChunk: o tp carrega
    // o chunk no tick seguinte e a fila re-tenta por 60 ticks (senao o jogador cai
    // num piso vazio e pode ficar dentro da parede quando ela for construida)
    for (var edx = -1; edx <= 1; edx++) {
      for (var edz = -1; edz <= 1; edz++) {
        enqueue(ecx + edx, ecz + edz, f)
        enqueue(ecx + edx, ecz + edz, f - 1)
      }
    }
    try { scanAround(server) } catch (e) { }
    player.tell(Text.literal('DreamMaze - andar ' + (f + 1) + '/' + FLOORS +
      ' (as escadas mudam de lugar a cada andar)'))
    return 1
  }

  function leave(ctx) {
    var player = ctx.source.player
    if (!player) return 0
    var server = player.level.getServer()
    var ow = server.overworld()
    var sp = ow.getSharedSpawnPos()
    var tx = sp.x
    var ty = 80
    var tz = sp.z
    var back = null
    try { back = player.persistentData.getString('dreammaze.back') } catch (e) { }
    if (back && back.length > 4) {
      var p = back.split('|')
      tx = parseFloat(p[0]); ty = parseFloat(p[1]); tz = parseFloat(p[2])
    }
    server.runCommandSilent('execute in minecraft:overworld run tp ' + player.name + ' ' + tx + ' ' + ty + ' ' + tz)
    return 1
  }

  function status(ctx) {
    var player = ctx.source.player
    if (!player) return 0
    var inDim = String(player.level.dimension).indexOf('dreammaze') >= 0
    var lines = ['DreamMaze v' + DMZ.VERSION + ': ' + (inDim ? 'dentro' : 'fora')]
    if (inDim) {
      var px = Math.floor(player.x)
      var pz = Math.floor(player.z)
      var f = Math.floor((player.y - PLATE) / FPITCH)
      var c = cellOf(px, pz)
      lines.push('andar ' + (f + 1) + '/' + FLOORS + '   celula ' + c[0] + ',' + c[1] +
        '   tile ' + Math.floor(px / TILE) + ',' + Math.floor(pz / TILE))
    }
    lines.push('grade ' + CELLS + 'x' + CELLS + ' celulas de ' + CELLP + ' (parede 1) | tile ' + TILE)
    lines.push('paredes moveis: ' + (DMZ.wallsEnabled ? 'on' : 'off') +
      '   alteracoes salvas: ' + Object.keys(DMZ.mods).length +
      '   fila: ' + DMZ.queueN)
    for (var i = 0; i < lines.length; i++) player.tell(Text.literal(lines[i]))
    return 1
  }

  function debugCmd(ctx) {
    var player = ctx.source.player
    var server = player ? player.level.getServer() : ctx.source.server
    var lvl = dreamLevel(server)
    var lines = []
    lines.push('dim do jogador: ' + (player ? String(player.level.dimension) : '?'))
    lines.push('dreamLevel: ' + (lvl ? String(lvl.dimension) : 'NAO ACHOU'))
    var st = DMZ.stats
    lines.push('eventos: ' + st.ev + '  enfileirados: ' + st.enq + '  construidos: ' + st.built +
      '  ja ok: ' + st.skip + '  sem chunk: ' + st.miss + '  erros: ' + st.err)
    lines.push('reenvios de chunk: ' + (DMZ.stats.resend | 0) + '  falhas: ' + (DMZ.stats.resendErr | 0) +
      '  ticks engasgados: ' + (DMZ.stats.stall | 0))
    lines.push('fila: ' + DMZ.queueN + '  cache gerador: ' + Object.keys(DMZ.gen).length +
      '  marcados: ' + Object.keys(DMZ.built).length)
    if (player && lvl) {
      var cx = Math.floor(player.x) >> 4
      var cz = Math.floor(player.z) >> 4
      var pf = Math.floor((player.y - PLATE) / FPITCH)
      var has = false
      try { has = lvl.getChunkSource().hasChunk(cx, cz) } catch (e) { }
      var ok = false
      try { ok = alreadyBuilt(lvl, cx, cz, pf) } catch (e) { }
      lines.push('chunk ' + cx + ',' + cz + ' andar ' + pf + ' carregado: ' + has + '  construido: ' + ok)
      var tx = Math.floor(player.x / TILE)
      var tz = Math.floor(player.z / TILE)
      var sc = stairCells(tx, tz, pf)
      var scl = ''
      for (var s = 0; s < sc.length; s++) scl += '[' + sc[s][0] + ',' + sc[s][1] + ']'
      lines.push('escadas deste andar/tile: ' + sc.length + ' ' + scl)
    }
    for (var i = 0; i < lines.length; i++) player.tell(Text.literal(lines[i]))
    return 1
  }

  // re-enfileira chunk-andares JA carregados ao redor (conserta area ja gerada)
  // pinta UMA camada horizontal do chunk inteiro com o labirinto atual
  function paintChunkLayer(level, cx, cz, f, layer) {
    var bx = cx * 16
    var bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var bits = effBits(tx, tz, f)
    var y = f * FPITCH + PLATE + layer
    var rooms = roomsNear(bx + 8, bz + 8, f)
    var lx, lz, x, z, st
    for (lz = 0; lz < 16; lz++) {
      z = bz + lz
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        if (rooms.length && inRoom(rooms, x, z)) continue   // sala fica intacta
        st = wallAt(x, z, bits, f, tx, tz) ? brickFor(x, y, z, f) : AIR
        level.setBlock(new BP(x, y, z), st, 2)
      }
    }
  }

  // /dreammaze remodel [raio]: sorteia labirintos NOVOS em volta do jogador e
  // troca parede por parede com a mesma animacao camada-a-camada da construcao.
  // nucleo do remodel, sem ctx — usado pelo comando e pelos eventos de terror
  function remodelAt(player, r) {
    if (!player) return 0
    var server = player.level.getServer()
    var lvl = dreamLevel(server)
    if (!lvl) return 0
    r = Math.max(1, Math.min(12, r | 0))
    var ccx = Math.floor(player.x) >> 4
    var ccz = Math.floor(player.z) >> 4
    var pf = Math.floor((player.y - PLATE) / FPITCH)
    if (pf < -1) pf = -1
    if (pf >= FLOORS) pf = FLOORS - 1
    var src = lvl.getChunkSource()
    DMZ.remodelSalt = ((DMZ.remodelSalt | 0) + 1) | 0
    var salt = DMZ.remodelSalt
    var q = []
    var tiles = {}
    var ff, dx, dz, cx, cz, tx, tz, key
    for (ff = Math.max(0, pf - 1); ff <= Math.min(FLOORS - 1, pf + 1); ff++) {
      for (dx = -r; dx <= r; dx++) {
        for (dz = -r; dz <= r; dz++) {
          cx = ccx + dx
          cz = ccz + dz
          try { if (!src.hasChunk(cx, cz)) continue } catch (e) { continue }
          q.push([cx, cz, ff])
          tx = Math.floor(cx / TILE_CHUNKS)
          tz = Math.floor(cz / TILE_CHUNKS)
          tiles[tx + '|' + tz + '|' + ff] = [tx, tz, ff]
        }
      }
    }
    for (key in tiles) {
      var t = tiles[key]
      DMZ.rgen[key] = makeBits(t[0], t[1], t[2], salt)
      DMZ.eff[key] = null
      delete DMZ.gen[key]
      var pre = t[0] + ',' + t[1] + ',' + t[2] + ','
      for (var mk in DMZ.mods) {
        if (mk.lastIndexOf(pre, 0) === 0) delete DMZ.mods[mk]
      }
    }
    DMZ.remodel = { active: true, queue: q, i: 0, layer: 0, salt: salt }
    return q.length
  }

  function remodel(ctx, r) {
    var player = ctx.source.player
    if (!player) return 0
    var n = remodelAt(player, r)
    if (!n) { msg(ctx, 'Dimensao nao encontrada'); return 0 }
    msg(ctx, 'Refazendo o labirinto: ' + n + ' chunk-andares, ' +
      (n * WALLH / 20).toFixed(0) + ' s')
    return 1
  }

  function stopRemodel(ctx) {
    if (DMZ.remodel) DMZ.remodel.active = false
    if (ctx) msg(ctx, 'Refazer o labirinto: parado')
    return 1
  }

  // avanca 1 camada por tick = a parede sobe/afunda na frente do jogador
  function stepRemodel(server) {
    var rm = DMZ.remodel
    if (!rm || !rm.active) return
    var lvl = dreamLevel(server)
    if (!lvl) { rm.active = false; return }
    if (rm.i >= rm.queue.length) {
      rm.active = false
      DMZ.dirty = true
      // consolida: o labirinto novo passa a ser o gerado (senao DMZ.rgen cresce sem fim)
      for (var rk in DMZ.rgen) {
        DMZ.gen[rk] = DMZ.rgen[rk]
        DMZ.eff[rk] = null
      }
      DMZ.rgen = {}
      return
    }
    var job = rm.queue[rm.i]
    paintChunkLayer(lvl, job[0], job[1], job[2], rm.layer)
    rm.layer++
    if (rm.layer >= WALLH) {
      rm.layer = 0
      rm.i++
    }
  }

  function rebuild(ctx, r) {
    var player = ctx.source.player
    if (!player) return 0
    var server = player.level.getServer()
    var lvl = dreamLevel(server)
    if (!lvl) { msg(ctx, 'Dimensao nao encontrada'); return 0 }
    r = Math.max(1, Math.min(24, r | 0))
    var ccx = Math.floor(player.x) >> 4
    var ccz = Math.floor(player.z) >> 4
    var pf = Math.floor((player.y - PLATE) / FPITCH)
    if (pf < -1) pf = -1
    if (pf >= FLOORS) pf = FLOORS - 1
    var src = lvl.getChunkSource()
    var n = 0
    for (var ff = pf; ff >= pf - 1; ff--) {
      if (ff < 0) continue
      for (var dx = -r; dx <= r; dx++) {
        for (var dz = -r; dz <= r; dz++) {
          var cx = ccx + dx
          var cz = ccz + dz
          try { if (!src.hasChunk(cx, cz)) continue } catch (e) { continue }
          delete DMZ.built[cx + ',' + cz + ',' + ff]
          if (enqueue(cx, cz, ff)) n++
        }
      }
    }
    player.tell(Text.literal('DreamMaze: ' + n + ' chunk-andares enfileirados (raio ' + r + ')'))
    return 1
  }

  function reset(ctx) {
    var player = ctx.source.player
    var server = player ? player.level.getServer() : ctx.source.server
    DMZ.mods = {}
    DMZ.eff = {}
    DMZ.effCount = 0
    DMZ.gen = {}
    DMZ.genN = 0
    DMZ.stairs = {}
    DMZ.stairN = 0
    DMZ.built = {}
    DMZ.plates = {}
    DMZ.builtCount = 0
    DMZ.dirty = true
    saveMods(server)
    msg(ctx, 'Overlay limpo (chunks ja gerados mantem o estado antigo; use /dreammaze rebuild)')
    return 1
  }

  // ------------------------------------------------------------------ API ---
  DMZ.cfg = {
    shiftPeriod: SHIFT_PERIOD, shiftCooldown: SHIFT_COOLDOWN,
    buildBudgetMs: BUILD_BUDGET_MS, buildMaxPerTick: BUILD_MAX_PER_TICK,
    floors: FLOORS, fpitch: FPITCH, plate: PLATE, wallH: WALLH,
    cellp: CELLP, cells: CELLS, tile: TILE, seed: SEED, stairs: STAIRS_PER_TILE, height: HEIGHT,
    roomRegion: ROOM_REGION, roomChance: ROOM_CHANCE, rooms: ROOMS_DEF,
    wallMix: WALL_MIX, floorMix: FLOOR_MIX,
    animLayerEvery: ANIM_LAYER_EVERY
  }
  DMZ.api = {
    buildFloor: buildFloor,
    buildChunk: buildChunk,
    alreadyBuilt: alreadyBuilt,
    effBits: effBits,
    genBits: genBits,
    stairCells: stairCells,
    buildPlate: buildPlate,
    stairHoleAt: stairHoleAt,
    wallAt: wallAt,
    cellOf: cellOf,
    degreeOf: degreeOf,
    makeBits: makeBits,
    seedOf: seedOf,
    xs32: xs32,
    mul32: mul32,
    tileConnected: tileConnected,
    roomAt: roomAt,
    roomsNear: roomsNear,
    inRoom: inRoom,
    pasteRoom: pasteRoom,
    attachLoot: attachLoot,
    paintMuseum: paintMuseum,
    drainPaintings: drainPaintings,
    buildTrees: buildTrees,
    buildChests: buildChests,
    buildLamps: buildLamps,
    buildSewage: buildSewage,
    sewageTop: SEWAGE_TOP,
    sewageY0: SEWAGE_Y0,
    lampFloor: LAMP_FLOOR,
    fineOpen: fineOpen,
    fineBits: fineBits,
    stateOfSpec: stateOfSpec,
    roomLootIdx: roomLootIdx,
    roomLoot: ROOM_LOOT,
    decodeRoom: decodeRoom,
    edgeIsOpen: edgeIsOpen,
    hash3: hash3,
    pickMix: pickMix,
    paintChunkLayer: paintChunkLayer,
    remodel: remodel,
    remodelAt: remodelAt,
    stepRemodel: stepRemodel,
    onBlockBreak: onBlockBreak,
    onBlockPlace: onBlockPlace,
    onRightClickBlock: onRightClickBlock,
    guardFire: guardFire,
    flipEdge: flipEdge,
    punirQuebra: punirQuebra,
    queueWallAnim: queueWallAnim,
    stepAnims: stepAnims,
    structMats: MATS,
    isStructurePos: isStructurePos,
    blockIdOf: blockIdOf,
    dreamLevel: dreamLevel,
    enqueue: enqueue,
    scanAround: scanAround,
    drainQueue: drainQueue,
    onChunkLoad: onChunkLoad,
    shiftOneWall: shiftOneWall,
    markBuilt: markBuilt,
    saveMods: saveMods,
    loadMods: loadMods,
    onBlockBreak: onBlockBreak,
    onExplosionStart: onExplosionStart,
    onFinalizeSpawn: onFinalizeSpawn,
    guardFlight: guardFlight,
    isOp: isOp,
    debugCmd: debugCmd,
    rebuild: rebuild,
    enter: enter,
    leave: leave,
    status: status,
    reset: reset,
    msg: msg
  }

  // ------------------------------------------------------------ registro ----
  // ID unico por CARGA do script: cada /reload gera um novo, entao TODA carga
  // registra handlers novos e aposenta os anteriores. Nao existe mais o risco de
  // esquecer de subir um numero de versao (foi o que travou o /reload em 30/11).
  var VER = 'L' + Date.now()
  function needReg(kind) {
    if (DMZ.ver[kind] === VER) return false
    DMZ.ver[kind] = VER
    return true
  }
  function stale(kind) { return DMZ.ver[kind] !== VER }

  if (needReg('chunk')) try {
    var ChunkLoad = Java.loadClass('net.neoforged.neoforge.event.level.ChunkEvent$Load')
    NativeEvents.onEvent(ChunkLoad, function (event) {
      if (stale('chunk')) return
      try { DMZ.api.onChunkLoad(event) } catch (e) { DMZ.stats.err++; console.error('[DreamMaze] chunk: ' + e) }
    })
  } catch (e) { console.error('[DreamMaze] registro ChunkEvent: ' + e) }

  if (needReg('break')) try {
    var BreakEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$BreakEvent')
    NativeEvents.onEvent(BreakEvent, function (event) { if (stale('break')) return; onBlockBreak(event) })
    var PlaceEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$EntityPlaceEvent')
    NativeEvents.onEvent(PlaceEvent, function (event) { if (stale('break')) return; onBlockPlace(event) })
    var RightClick = Java.loadClass('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickBlock')
    NativeEvents.onEvent(RightClick, function (event) { if (stale('break')) return; onRightClickBlock(event) })
  } catch (e) { console.error('[DreamMaze] registro BreakEvent: ' + e) }

  if (needReg('boom')) try {
    var ExplosionStart = Java.loadClass('net.neoforged.neoforge.event.level.ExplosionEvent$Start')
    NativeEvents.onEvent(ExplosionStart, function (event) { if (stale('boom')) return; onExplosionStart(event) })
  } catch (e) { console.error('[DreamMaze] registro ExplosionEvent: ' + e) }

  if (needReg('spawn')) try {
    var FinalizeSpawn = Java.loadClass('net.neoforged.neoforge.event.entity.living.FinalizeSpawnEvent')
    NativeEvents.onEvent(FinalizeSpawn, function (event) { if (stale('spawn')) return; onFinalizeSpawn(event) })
  } catch (e) { console.error('[DreamMaze] registro FinalizeSpawn: ' + e) }

  if (needReg('loaded')) try {
    ServerEvents.loaded(function (event) { if (stale('loaded')) return; loadMods(event.server) })
  } catch (e) { console.error('[DreamMaze] registro loaded: ' + e) }

  if (needReg('tick')) try {
    ServerEvents.tick(function (event) {
      if (stale('tick')) return
      try { tickBody(event) } catch (e) { DMZ.stats.err++; console.error('[DreamMaze] tick: ' + e) }
    })
  } catch (e) { console.error('[DreamMaze] registro tick: ' + e) }

  function tickBody(event) {
    {
      var server = event.server
      var tc = server.tickCount
      var wallNow = Date.now()
      var delta = DMZ.lastTickAt ? (wallNow - DMZ.lastTickAt) : 0
      DMZ.lastTickAt = wallNow
      // stall = tick anterior demorou muito: o servidor esta engasgado (geracao de
      // mundo/IO). Nao empilha construcao em cima; deixa o tick respirar.
      var stalled = delta > 250
      if (stalled) DMZ.stats.stall = (DMZ.stats.stall | 0) + 1
      if (!DMZ.inited) { DMZ.inited = true; loadMods(server) }
      if (tc % 100 === 0) saveMods(server)
      // 1) o chunk em que o jogador esta sai na hora (sem chao plano embaixo)
      if (!stalled && tc % 5 === 0) { try { buildUnderPlayers(server) } catch (eu) { DMZ.stats.err++ } }
      if (tc % 20 === 0) scanAround(server)
      // 2) o resto entra pela fila, com orcamento por tick
      if (DMZ.queueN > 0 && !stalled) drainQueue(server)
      // 3) medidor: de vez em quando diz no log quanto a fila esta custando
      if (tc % 200 === 0 && DMZ.queueN > 40) {
        console.info('[DreamMaze] fila=' + DMZ.queueN + ' construidos=' + DMZ.stats.built +
          ' urgentes=' + (DMZ.stats.urgent | 0) +
          ' ms_desde_ultimo_aviso=' + (DMZ.stats.msLast | 0) +
          ' stalls=' + (DMZ.stats.stall | 0))
        DMZ.stats.msLast = 0
      }
      try { stepAnims() } catch (ea) { DMZ.stats.err++ }
      if (DMZ.reopenQ && DMZ.reopenQ.length) {
        var fq = []
        for (var qi = 0; qi < DMZ.reopenQ.length; qi++) {
          var jq = DMZ.reopenQ[qi]
          if (tc >= jq.at) {
            for (var qj = 0; qj < jq.ed.length; qj++) {
              var ed2 = jq.ed[qj]
              try { flipEdge(server, jq.lvl, jq.pl, ed2[0], ed2[1], ed2[2], ed2[3], ed2[4], ed2[5], true) } catch (eq) { }
            }
          } else fq.push(jq)
        }
        DMZ.reopenQ = fq
      }
      try { drainPaintings(server) } catch (ep) { DMZ.stats.err++ }
      try { stepRemodel(server) } catch (er) { DMZ.stats.err++ }
      if (tc % 20 === 0 && !stalled) { try { guardFire(server) } catch (ef) { DMZ.stats.err++ } }

      var players = server.getPlayerList().getPlayers()
      for (var fp = 0; fp < players.size(); fp++) {
        var fpl = players.get(fp)
        var fIn = String(fpl.level.dimension).indexOf('dreammaze') >= 0
        guardFlight(fpl, fIn)
        // caiu abaixo do mundo (espectador atravessa o piso em min_y=0) -> volta
        if (fIn && fpl.y < -62.5) {
          try {
            server.runCommandSilent('execute in ' + DIM_ID + ' run tp ' + fpl.name + ' 215.5 2 215.5')
            fpl.tell(Text.literal('DreamMaze: voce caiu fora do mundo - voltando para a entrada'))
          } catch (ef) { }
        }
      }

      if (!DMZ.wallsEnabled) return
      if (tc % DMZ.cfg.shiftPeriod !== 0) return
      for (var p = 0; p < players.size(); p++) {
        var pl = players.get(p)
        try {
          if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
          var last = DMZ.session[pl.name] || -99999
          if (tc - last < DMZ.cfg.shiftCooldown) continue
          // nao gasta a vez num andar onde parede nao se mexe
          var fpl2 = Math.floor((pl.y - PLATE) / FPITCH)
          if (fpl2 === NARROW_FLOOR) continue
          var fechadas = []
          for (var q = 0; q < SHIFT_WAVE; q++) {
            var ed = shiftOneWall(server, pl.level, pl, 'close')
            if (ed) fechadas.push(ed)
          }
          if (!fechadas.length) continue
          // reabre EXATAMENTE as mesmas arestas 5 s depois
          if (!DMZ.reopenQ) DMZ.reopenQ = []
          DMZ.reopenQ.push({ at: tc + SHIFT_REOPEN, lvl: pl.level, pl: pl, ed: fechadas })
          DMZ.session[pl.name] = tc
        } catch (e) { console.error('[DreamMaze] shift: ' + e) }
      }
    }
  }

  if (needReg('cmd')) try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      var A = event.arguments
      event.register(
        C.literal('dreammaze')
          .executes(function (ctx) { return status(ctx) })
          .then(C.literal('enter')
            .executes(function (ctx) { return enter(ctx, 1) })
            .then(C.argument('andar', A.INTEGER.create(event))
              .executes(function (ctx) { return enter(ctx, A.INTEGER.getResult(ctx, 'andar')) })))
          .then(C.literal('leave').executes(function (ctx) { return leave(ctx) }))
          .then(C.literal('status').executes(function (ctx) { return status(ctx) }))
          .then(C.literal('debug').executes(function (ctx) { return debugCmd(ctx) }))
          .then(C.literal('rebuild')
            .executes(function (ctx) { return rebuild(ctx, 8) })
            .then(C.argument('raio', A.INTEGER.create(event))
              .executes(function (ctx) { return rebuild(ctx, A.INTEGER.getResult(ctx, 'raio')) })))
          .then(C.literal('remodel')
            .requires(function (src) { return src.hasPermission(2) })
            .executes(function (ctx) { return remodel(ctx, 4) })
            .then(C.argument('raio', A.INTEGER.create(event))
              .executes(function (ctx) { return remodel(ctx, A.INTEGER.getResult(ctx, 'raio')) }))
            .then(C.literal('stop').executes(function (ctx) { return stopRemodel(ctx) })))
          .then(C.literal('reset')
            .requires(function (src) { return src.hasPermission(2) })
            .executes(function (ctx) { return reset(ctx) }))
          .then(C.literal('walls')
            .requires(function (src) { return src.hasPermission(2) })
            .then(C.literal('on').executes(function (ctx) {
              DMZ.wallsEnabled = true; msg(ctx, 'Paredes movedicas: LIGADAS'); return 1
            }))
            .then(C.literal('off').executes(function (ctx) {
              DMZ.wallsEnabled = false; msg(ctx, 'Paredes movedicas: DESLIGADAS'); return 1
            })))
      )
    })
  } catch (e) { console.error('[DreamMaze] registro comando: ' + e) }

  console.info('[DreamMaze] v' + DMZ.VERSION + ' carregado: ' + CELLS + 'x' + CELLS +
    ' celulas de ' + CELLP + ' (parede 1) por tile de ' + TILE + ' — ' + FLOORS + ' andares, ' +
    STAIRS_PER_TILE + ' escadas/andar')

})()

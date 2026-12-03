// As 4 portas da sala dao em corredor no labirinto de verdade?
const fs = require('fs');
global.console = console; global.dreammaze = {};
const registry = { 'minecraft:air': { air: true } };
for (const id of ['minecraft:stone_bricks','minecraft:mud_bricks','minecraft:deepslate_tiles','minecraft:water','minecraft:lantern','minecraft:stone','minecraft:mossy_stone_bricks','minecraft:cracked_stone_bricks',
  'minecraft:white_concrete','minecraft:pink_concrete','minecraft:deepslate_bricks','minecraft:cracked_deepslate_bricks',
  'minecraft:andesite','minecraft:calcite','minecraft:tuff','minecraft:gravel','minecraft:coal_ore','minecraft:iron_ore',
  'minecraft:smooth_quartz','minecraft:sea_lantern','minecraft:white_wool','minecraft:pink_wool','minecraft:chest',
  'minecraft:red_concrete','minecraft:orange_concrete','minecraft:yellow_concrete','minecraft:lime_concrete',
  'minecraft:green_concrete','minecraft:cyan_concrete','minecraft:light_blue_concrete','minecraft:blue_concrete',
  'minecraft:purple_concrete','minecraft:magenta_concrete','minecraft:bookshelf','minecraft:oak_planks']) registry[id] = { air: false };
const rooms = JSON.parse(fs.readFileSync('rooms_data.json','utf8'));
for (const r of rooms) for (const id of r.palette) { const b = id.split('[')[0]; if (!registry[b]) registry[b] = { air: false }; }
const stateCache = {};
const mk = (id) => ({ id, isAir(){return !!registry[id].air;}, getBlock(){return {id}}, defaultBlockState(){return this} });
class FakePos { constructor(x,y,z){ this.x=x|0; this.y=y|0; this.z=z|0; } }
const loaded = {};
const LC = (n) => {
  if (loaded[n]) return loaded[n];
  let c;
  if (n === 'net.minecraft.core.BlockPos') c = FakePos;
  else if (n === 'net.minecraft.resources.ResourceLocation') c = { parse: (s)=>s };
  else if (n === 'net.minecraft.core.registries.BuiltInRegistries') c = { BLOCK: { get(id){ if(!registry[id]) throw new Error('bloco '+id); if(!stateCache[id]) stateCache[id]=mk(id); return { defaultBlockState: ()=>stateCache[id] }; } } };
  else if (n === 'net.minecraft.resources.ResourceKey') c = { create:(reg,id)=>({reg,id}) };
  else if (n === 'net.minecraft.core.registries.Registries') c = { LOOT_TABLE:'minecraft:loot_table' };
  else c = { __class:n };
  loaded[n]=c; return c;
};
global.Java = { loadClass: LC };
global.NativeEvents = { onEvent(){} };
global.ServerEvents = { loaded(){}, tick(){}, commandRegistry(){} };
global.Text = { literal:(s)=>({text:s,s}) };
require('vm').runInThisContext(fs.readFileSync('dreammaze.js','utf8'), { filename: 'dreammaze.js' });
const D = global.dreammaze, A = D.api, C = D.cfg;
const F = 7, y0 = F * C.fpitch + 1;
function level(){ const b=new Map(); return { dimension:'ResourceKey[minecraft:dimension / dreammaze:dreammaze]', b,
  getServer(){ return { runCommandSilent(){return 1;} }; }, getBlockEntity(){ return { setLootTable(){}, setLootTableSeed(){} }; },
  setBlock(p,s){ if(!s){ global.NULOS++; return true; } b.set(p.x+','+p.y+','+p.z,s.id); return true; },
  getBlockState(p){ const id=b.get(p.x+','+p.y+','+p.z); return id?mk(id):stateCache['minecraft:air']; } }; }
const salas = [];
for (let rx = -20; rx < 20; rx++) for (let rz = -20; rz < 20; rz++) {
  const r = A.roomAt(rx, rz, F); if (r && salas.length < 6) salas.push(r);
}
const total = { sul:0, norte:0, leste:0, oeste:0 };
for (const achou of salas) {
  const lv = level();
  const cx0=Math.floor(achou.ox/16)-1, cz0=Math.floor(achou.oz/16)-1;
  const cx1=Math.floor((achou.ox+23)/16)+1, cz1=Math.floor((achou.oz+23)/16)+1;
  for (let cx=cx0; cx<=cx1; cx++) for (let cz=cz0; cz<=cz1; cz++) A.buildFloor(lv,cx,cz,F);
  const at=(x,y,z)=>lv.b.get(x+','+y+','+z)||'minecraft:air';
  const yy = y0+1;
  const portas = [
    ['sul',   achou.ox+11, achou.oz+24],
    ['norte', achou.ox+11, achou.oz-1],
    ['leste', achou.ox+24, achou.oz+11],
    ['oeste', achou.ox-1,  achou.oz+11],
  ];
  const linha = [];
  for (const [nome,x,z] of portas) {
    const ok = at(x,yy,z) === 'minecraft:air' && at(x,yy+1,z) === 'minecraft:air';
    if (ok) total[nome]++;
    linha.push(nome + ':' + (ok ? 'aberta' : 'MURO'));
  }
  console.log('  sala ' + String(achou.ox+','+achou.oz).padEnd(14) + linha.join('  '));
}
console.log('');
console.log('portas com passagem livre: ' + JSON.stringify(total) + ' de ' + salas.length + ' salas');
process.exit(0);

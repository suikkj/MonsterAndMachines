// dump_bits.js — exporta os bits gerados pelo dreammaze.js para o mirror.py
const fs = require('fs');
const cases = [];
for (const tx of [0, 1, -7, 33]) for (const tz of [0, 5, -12]) for (const f of [0, 3, 9]) cases.push([tx, tz, f]);

const registry = { 'minecraft:air':{air:true},'minecraft:stone_bricks':{air:false},'minecraft:cracked_stone_bricks':{air:false},
  'minecraft:mossy_stone_bricks':{air:false},'minecraft:nether_bricks':{air:false},'minecraft:stone_brick_slab':{air:false},
  'minecraft:moss_block':{air:false},'minecraft:barrier':{air:false} };
const cache = {};
function makeState(id){return {id,isAir(){return !!registry[id].air;},getBlock(){return {id};},defaultBlockState(){return this;}};}
class P{constructor(x,y,z){this.x=x|0;this.y=y|0;this.z=z|0;}}
const L={};
function loadClass(n){
  if(L[n])return L[n];
  let c;
  if(n==='net.minecraft.core.BlockPos')c=P;
  else if(n==='net.minecraft.resources.ResourceLocation')c={parse:s=>s};
  else if(n==='net.minecraft.core.registries.BuiltInRegistries')c={BLOCK:{get(id){if(!registry[id])throw new Error(id);if(!cache[id])cache[id]=makeState(id);return {defaultBlockState:()=>cache[id]};}}};
  else c={__class:n};
  L[n]=c;return c;
}
global.Java={loadClass};global.NativeEvents={onEvent(){}};
global.ServerEvents={loaded(){},tick(){},commandRegistry(){}};
global.Text={literal:s=>({text:s})};global.dreammaze={};
require('vm').runInThisContext(fs.readFileSync(process.argv[2]||'dreammaze.js','utf8'),{filename:'dreammaze.js'});
const DMZ=global.dreammaze;
const out=cases.map(([tx,tz,f])=>({tx,tz,f,bits:Array.from(DMZ.api.effBits(tx,tz,f))}));
fs.writeFileSync('bits.json',JSON.stringify(out));
console.log('bits.json: '+out.length+' casos, '+(fs.statSync('bits.json').size/1e6).toFixed(2)+' MB');

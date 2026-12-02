import dev.latvian.mods.rhino.*;
import java.nio.file.*;

/** Roda o dreammaze.js no Rhino REAL do KubeJS (dev.latvian.mods.rhino) com stubs. */
public class RhinoRun {

  static final String PRELUDE = String.join("\n",
      "var __errs = [];",
      "var global = this; global.dreammaze = {};",
      "var console = {",
      "  info: function(s){}, ",
      "  warn: function(s){},",
      "  error: function(s){ __errs.push(String(s)) }",
      "};",
      "function __state(id){",
      "  var st = { id: id, isAir: function(){ return id === 'minecraft:air' },",
      "             getBlock: function(){ return { id: id } } };",
      "  st.defaultBlockState = function(){ return st };",
      "  return st;",
      "}",
      "var Java = { loadClass: function(n){",
      "  if (n.indexOf('BlockPos') >= 0) return function(x,y,z){ this.x=x; this.y=y; this.z=z };",
      "  if (n.indexOf('ResourceLocation') >= 0) return { parse: function(s){ return s } };",
      "  if (n.indexOf('BuiltInRegistries') >= 0) return { BLOCK: {",
      "      get: function(id){ return { defaultBlockState: function(){ return __state(id) }, getKey: function(){ return id } } },",
      "      getKey: function(){ return 'minecraft:stone_bricks' }",
      "  } };",
      "  return {};",
      "} };",
      "var __native = []; var __tickCb = null; var __loadedCb = null; var __cmdCb = null;",
      "var NativeEvents = { onEvent: function(cls, cb){ __native.push(cb) } };",
      "var ServerEvents = {",
      "  loaded: function(cb){ __loadedCb = cb },",
      "  tick: function(cb){ __tickCb = cb },",
      "  commandRegistry: function(cb){ __cmdCb = cb }",
      "};",
      "var Text = { literal: function(s){ return { text: s } } };",
      "var __blocks = {};",
      "var __level = {",
      "  dimension: 'dreammaze',",
      "  setBlock: function(p, st){ __blocks[p.x + ',' + p.y + ',' + p.z] = st.id; return true },",
      "  getBlockState: function(p){ var id = __blocks[p.x + ',' + p.y + ',' + p.z];",
      "    return __state(id || 'minecraft:air') },",
      "  getServer: function(){ return null }",
      "};");

  public static void main(String[] args) throws Exception {
    ContextFactory f = new ContextFactory();
    Context cx = f.enter();
    ScriptableObject scope = cx.initStandardObjects();
    cx.evaluateString(scope, PRELUDE, "prelude", 1, null);
    String src = new String(Files.readAllBytes(Paths.get(args[0])), "UTF-8");

    boolean loadOk = true;
    try {
      cx.evaluateString(scope, src, args[0], 1, null);
      System.out.println("[rhino] script carregou");
    } catch (Throwable t) {
      loadOk = false;
      System.out.println("[rhino] FALHOU no load: " + t);
      t.printStackTrace(System.out);
    }
    if (!loadOk) return;

    if (args.length > 1) {
      String sweep = new String(Files.readAllBytes(Paths.get(args[1])), "UTF-8");
      Object r = cx.evaluateString(scope, sweep, args[1], 1, null);
      System.out.println(String.valueOf(r));
      return;
    }

    String[] probes = {
        "global.dreammaze.api.effBits(0, 1, 4).length",
        "global.dreammaze.api.stairCells(0, 1, 4).length",
        "global.dreammaze.api.buildFloor(__level, 13, 28, 4)",
        "global.dreammaze.api.buildFloor(__level, 6, 22, 4)",
        "global.dreammaze.api.tileConnected(global.dreammaze.api.effBits(0, 1, 4))",
        "global.dreammaze.api.alreadyBuilt(__level, 13, 28, 4)",
        "global.dreammaze.api.isFree({name:'suikkj'})",
        "__dummy = 0",
    };
    for (String p : probes) {
      try {
        Object r = cx.evaluateString(scope, p, "probe", 1, null);
        System.out.println("[rhino] OK     " + p + " -> " + String.valueOf(r));
      } catch (Throwable t) {
        System.out.println("[rhino] FALHOU " + p + " -> " + t);
      }
    }
    System.out.println("[rhino] blocos escritos: " +
        cx.evaluateString(scope, "Object.keys(__blocks).length", "p", 1, null));
    System.out.println("[rhino] erros de console: " +
        cx.evaluateString(scope, "__errs.length", "p", 1, null));
    Object e0 = cx.evaluateString(scope, "__errs.join(' | ')", "p", 1, null);
    if (e0 != null && !e0.toString().isEmpty()) System.out.println("[rhino] " + e0);
  }
}

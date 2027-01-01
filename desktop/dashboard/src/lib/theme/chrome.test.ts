import { describe, it, expect } from "vitest";
import { DEFAULT_MENUBAR, nativeMenuSettings, parseMenuBar } from "./chrome";
import { parsePack, parseWidget } from "./pack";

describe("portable menu bars", () => {
  it("keeps only the style and internal shortcuts, with two distinct visible metrics", () => {
    const menubar = {...DEFAULT_MENUBAR, raw:"personal", cost:22, credentials:"never"};
    const saved = parsePack({schema:"tt-pack/v1",name:"Test",menubar},true);
    expect(saved?.menubar).toEqual(DEFAULT_MENUBAR);
    expect(saved?.widget).toBeUndefined();
    expect(saved?.pet).toBeUndefined();
    for (const data of [{items:[]},{items:["clock","clock"]},{items:["clock",null]},
      {icon:"none",items:["none","none"]},{accent:"currentColor"},{divider:"custom"},
      {layout:"floating"},{icon:"image"},{shortcuts:[]},{shortcuts:["/dashboard"]},
      {shortcuts:["themes","themes"]},{shortcuts:["themes","community","dashboard","self-host","leaderboard"]}]) {
      expect(parseMenuBar({...menubar,...data})).toBeNull();
    }
    expect(parseMenuBar({items:["date","clock"]})).toEqual(DEFAULT_MENUBAR);
    expect(parseMenuBar({items:["none","none"],icon:"cat"})).toBeTruthy();
  });
  it("does not forward web style fields or web clocks to native metric slots", () => {
    expect(nativeMenuSettings({...DEFAULT_MENUBAR,icon:"none"})).toEqual([]);
    expect(nativeMenuSettings({...DEFAULT_MENUBAR,items:["todayCost","todayTokens"],icon:"static"})).toEqual([
      ["menuBarItems",["todayCost","todayTokens"]],["showStats",true],["menuBarIconStyle","static"],
    ]);
  });
  it("keeps old widgets byte-compatible and validates new layout, clock and calendar fields", () => {
    const preset={bar:"round",accent:"auto"};
    expect(parseWidget({...preset,skin:"plain",layout:"wide",seconds:false})).toEqual(preset);
    expect(parseWidget({...preset,kind:"calendar",seconds:true})).toEqual({...preset,kind:"calendar"});
    expect(parseWidget({...preset,kind:"clock",seconds:true})?.seconds).toBe(true);
    expect(parseWidget({...preset,skin:"glass",layout:"square"})?.layout).toBe("square");
    for (const data of [{seconds:1},{skin:"gradient"},{layout:"3-wide"}]) expect(parseWidget({...preset,...data})).toBeNull();
  });
});

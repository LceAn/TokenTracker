import { it, expect } from "vitest";
import { creditRemix, designUrl, readDesignHash, selectPart } from "./design-link";
import { DEFAULT_MENUBAR } from "../../lib/theme/chrome";
import { parsePack } from "../../lib/theme/pack";
import graphite from "../../content/themes/graphite.json";

const pack={schema:"tt-pack/v1",name:"窗边 # & ? 🌿",author:"Lee",menubar:DEFAULT_MENUBAR,widget:{accent:"auto",bar:"slim"}};
it("puts a validated pack in a fragment without carrying login, draft or user identifiers",()=>{
  const url = new URL(designUrl({...pack,userId:"not included"},"https://host.test/login?next=/settings"));
  expect(url.href.split("#")[0]).toBe("https://host.test/themes");
  expect(readDesignHash(url.hash)).toEqual(parsePack(pack,true));
  expect(creditRemix(pack)).toMatchObject({credit:pack.name+" · Lee",author:""});
});
it("never opens an invalid, oversized or external-background link",()=>{
  const other={...pack,dashboard:{theme:{...graphite,backdrop:{kind:"image",image:"https://images.example.org/small.png"}},font:"mono",cards:"flat",scale:100}};
  expect(designUrl(other,"https://host.test")).toBeNull();
  expect(readDesignHash("#studio")).toBeUndefined();
  for(const x of ["","%E0","x".repeat(8000),JSON.stringify(other),'{"schema":"tt-pack/v1","name":"X","menubar":{}}']){
    expect(readDesignHash("#design="+x)).toBeNull();
  }
});
it("extracts only the requested module with its original accent and attribution",()=>{
  const full={...pack,credit:"A",dashboard:{theme:graphite}};
  for(const type of ["widget","menubar"]) {
    const part=selectPart(full,type);
    expect(part[type].accent).toBe(graphite.colors.light.accent);
    expect(part.credit).toBe("A");
    expect(part.dashboard).toBeUndefined();
    expect(part[type==="widget"?"menubar":"widget"]).toBeUndefined();
  }
  expect(selectPart(pack,"pet")).toBeNull();
});

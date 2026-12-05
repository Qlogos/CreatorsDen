export function isNewYork(prompt){
  return /\b(?:nyc|n\.?y\.?c\.?|new\s+york(?:\s+city)?|manhattan|brooklyn|times\s+square|big\s+apple)\b/i.test(prompt);
}
export function newYorkSpec(prompt){
  const night=/\b(?:night|midnight|dark)\b/i.test(prompt);
  const snow=/\b(?:snow|snowy|winter|blizzard)\b/i.test(prompt);
  const sunset=/\b(?:sunset|dusk|golden hour)\b/i.test(prompt);
  const theme={
    sky:night?"#192849":sunset?"#dc9a75":"#91b8d9",
    fog:night?"#303950":sunset?"#be9da3":"#a0b4c6",
    floor:snow?"#8998a8":"#484d57",
    primary:"#b3a999",secondary:"#697482",accent:"#f1c76e"
  };
  const parts=[];
  const add=(shape,x,y,z,w,h,d,color,material="stone",glow=false)=>{
    parts.push({shape,x,y,z,w,h,d,color,material,glow});
  };
  const box=(x,y,z,w,h,d,color,material,glow)=>add("box",x,y,z,w,h,d,color,material,glow);
  for(const [x,z,h,color] of [[-10,6,7,"#986953"],[10,7,6.5,"#a97963"],[-15,13,12,"#838b94"],
      [13,18,10,"#a3a0a0"],[-11,29,9,"#938a81"],[14,29,8,"#83796e"],[-15,36,12,"#8592a5"]]){
    box(x,h/2,z,4.6,h,4.2,color,"windows");
    box(x,h+.12,z,4.95,.24,4.45,"#b6a797");
    box(x,h+.5,z,2.1,.8,1.7,color);
  }
  // Empire State Building: stepped Art Deco shoulders and mast.
  for(const [y,w,h,d,color] of [[3.45,4.45,6.9,4.1,"#b4a58f"],[8.1,3.50,3.0,3.2,"#c8bca8"],
      [10.65,2.65,2.2,2.4,"#c6b8a5"],[12.32,1.77,1.20,1.7,"#d6cab7"],[13.23,1.05,.65,1.1,"#d7cfc2"]]){
    box(-8.6,y,18,w,h,d,color,"windows");
  }
  add("cylinder",-8.6,14.18,18,.13,1.75,.13,"#b9c1c6","smooth");
  add("sphere",-8.6,15.12,18,.18,.18,.18,"#f07b5b","smooth",true);

  // Chrysler Building: silver stepped crown and narrow spire.
  box(8.2,4.1,33,4.2,8.2,3.8,"#9aabc2","windows");
  box(8.2,9.0,33,3.05,1.65,2.9,"#b7c1cc","windows");
  for(let i=0;i<4;i++)
    add("cylinder",8.2,10.04+i*.59,33,2.9-i*.6,.62,2.9-i*.6,i%2?"#dbe5ef":"#aebdcb","smooth");
  add("cone",8.2,12.82,33,.42,1.82,.42,"#e3edf6","smooth");

  // Liberty, with a tablet, raised arm, torch and crown.
  const sx=7.05, sz=15.5, copper="#629b87", shadow="#497968";
  box(sx,.31,sz,3.1,.62,2.75,"#a99477");
  box(sx,1.14,sz,2.42,1.18,2.27,"#baaa90");
  box(sx,1.84,sz,1.85,.28,1.77,"#c4b497");
  add("cone",sx,2.66,sz,1.71,1.55,1.35,copper,"smooth");
  add("sphere",sx,3.63,sz,1.02,1.24,.74,copper,"smooth");
  add("sphere",sx,4.32,sz,.67,.86,.59,copper,"smooth");
  add("cylinder",sx,4.63,sz,.75,.18,.71,shadow,"smooth");
  for(const [dx,dz] of [[-.40,0],[-.28,-.25],[0,-.35],[.29,-.24],[.39,0]])
    add("cone",sx+dx,4.85,sz+dz,.12,.40,.15,copper,"smooth");
  box(sx-.51,3.59,sz-.35,.45,.72,.18,shadow,"smooth");
  add("cylinder",sx+.65,4.05,sz,.27,1.22,.25,copper,"smooth");
  add("cylinder",sx+.76,4.67,sz,.26,.40,.26,shadow,"smooth");
  add("sphere",sx+.76,5.03,sz,.30,.49,.30,"#ffce58","smooth",true);

  // Brooklyn Bridge portal and its stepped cable profile.
  for(const side of [-1,1]){
    const x=side*4.96;
    box(x,.41,27,.83,.82,1.56,"#ad9e89");
    box(x,3.36,27,.72,6.2,1.28,"#c0b098");
    box(x,6.65,27,.93,.43,1.56,"#d2c4ad");
    for(let i=0;i<13;i++){
      const z=11+i*1.4, y=1.80+4.55*((z-13)/14)**2;
      box(x,y,z,.12,.12,1.48,"#8594a4","smooth");
      if(i%2===0) box(x,(y+.58)/2,z,.075,y-.58,.08,"#a8b4be","smooth");
    }
  }
  box(0,5.77,27,10.58,.46,1.32,"#c9b8a0");
  box(0,6.26,27,10.77,.28,.74,"#dbccb6");

  // Parked yellow taxis are sized to stay clear of the runner's lane.
  for(const [x,z] of [[-5.38,5.6],[5.50,36]]){
    box(x,.43,z,1.37,.57,2.4,"#f5bd27","smooth");
    box(x,.83,z+.10,1.22,.39,1.35,"#f6c63e","smooth");
    box(x,.87,z-.60,1.03,.24,.055,"#4d6c82","smooth");
    box(x,.87,z+.80,1.03,.24,.055,"#4d6c82","smooth");
    box(x,1.08,z+.04,.44,.12,.23,"#f9e5a0","smooth",true);
    for(const dx of [-.55,.55]) for(const dz of [-.78,.76])
      add("sphere",x+dx,.23,z+dz,.35,.43,.48,"#2d3035","smooth");
  }
  // Subway-style entrance sign. Build letters as short horizontal runs.
  box(0,5.20,8,2.16,1.07,.22,"#203b37","smooth");
  const letters=[["101","111","111","111","101"],["111","100","100","100","111"],["101","101","010","010","010"]];
  const glyphs=[letters[0],letters[2],letters[1]];
  for(let letter=0;letter<glyphs.length;letter++){
    for(let row=0;row<5;row++){
      const line=glyphs[letter][row];
      for(let start=0;start<3;){
        if(line[start]==="0"){ start++; continue; }
        let end=start+1;
        while(end<3&&line[end]==="1") end++;
        box(-.76+letter*.63+(start+(end-start-1)/2)*.15,5.53-row*.155,7.872,
          (end-start)*.15,.148,.04,"#fff0cb","smooth",true);
        start=end;
      }
    }
  }
  for(const x of [-4.98,4.98]){
    add("cylinder",x,2.35,8,.12,4.7,.12,"#4f665e","smooth");
    box(x/2,4.73,8,Math.abs(x),.13,.14,"#4f665e","smooth");
  }
  if(snow) for(const [x,z] of [[-5.15,11],[5.2,22],[-5.2,34]])
    add("sphere",x,.09,z,.91,.24,2.05,"#e0e8f1","smooth");
  return {
    version:1, style:"nyc", name:"New York City",
    reply:"Yellow cabs, Lady Liberty, and the Brooklyn Bridge. Welcome to New York!",
    theme, parts, features:[]
  };
}

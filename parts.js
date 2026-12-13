// A handoff between networks can interrupt a response after the HTTP headers.
// Finish the whole resource before adding its geometry or decoding a grid.
export async function readPart(url,asJSON=false){
 const local=/^(blob:|data:)/.test(url);
 for(let i=0;i<3;i++){
  let response;
  try{
   response=await fetch(url,i?{cache:'reload'}:undefined);
   if(!response.ok)throw Error('读取资源失败 ('+response.status+')');
   return await (asJSON?response.json():response.arrayBuffer());
  }catch(error){
   const code=response?.status;
   if(local||i===2||(code>=400&&code<500&&code!==408&&code!==429))throw error;
   await new Promise(resolve=>setTimeout(resolve,[520,1700][i]));
  }
 }
}

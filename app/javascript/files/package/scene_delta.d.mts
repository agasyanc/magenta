export type SceneIndex={objects:string[],pages:string[],layout:string[]}
export function indexScene(content:string):SceneIndex
export function indexedScene(base:{content:string,index:SceneIndex},content:string,indices:number[]):
  {index:SceneIndex,delta:{objects:{length:number,put:[number,string][]}}}|undefined
export function prepareIndex(snapshot:{content:string},pause:(fraction:number)=>Promise<void>):Promise<SceneIndex>
